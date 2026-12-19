import { dbQuery, dbQueryOne, isDatabaseConfigured } from './db';
import { getSessionUserProfile } from './auth-server';
import { isLeadershipRole } from './permissions';
import { isUuidLike } from './slugs';
import type { MediaAlbumItem, MediaGalleryItem, MediaVisibilityStatus, SermonItem, UserProfile } from './types';

export interface MediaAccessResolution {
  status: 'ok' | 'auth_required' | 'forbidden' | 'not_found';
  user: UserProfile | null;
  visibility: MediaVisibilityStatus;
  canView: boolean;
  canShare: boolean;
  canDownload: boolean;
  item: MediaGalleryItem | null;
  redirectToSlug?: string | null;
}

export interface AlbumAccessResolution {
  status: 'ok' | 'auth_required' | 'forbidden' | 'not_found';
  user: UserProfile | null;
  visibility: MediaVisibilityStatus;
  canView: boolean;
  canShare: boolean;
  canDownload: boolean;
  album: MediaAlbumItem | null;
  photos: MediaGalleryItem[];
  redirectToSlug?: string | null;
}

export interface SermonAccessResolution {
  status: 'ok' | 'auth_required' | 'forbidden' | 'not_found';
  user: UserProfile | null;
  visibility: MediaVisibilityStatus;
  canView: boolean;
  sermon: SermonItem | null;
  redirectToSlug?: string | null;
}

export function resolveVisibilityMode(
  rawVisibility?: string | null,
  isPublished?: boolean | null
): MediaVisibilityStatus {
  if (
    rawVisibility === 'published' ||
    rawVisibility === 'members_only' ||
    rawVisibility === 'leaders_only' ||
    rawVisibility === 'unpublished'
  ) {
    return rawVisibility;
  }
  return isPublished ? 'published' : 'unpublished';
}

export async function getMediaItemWithAccess(
  identifier: string,
  expectedType?: 'video' | 'image'
): Promise<MediaAccessResolution> {
  const user = await getSessionUserProfile();
  const cleanId = decodeURIComponent(String(identifier || '').trim());
  if (!isDatabaseConfigured() || !cleanId) {
    return {
      status: 'not_found',
      user,
      visibility: 'unpublished',
      canView: false,
      canShare: false,
      canDownload: false,
      item: null,
    };
  }

  let row: (MediaGalleryItem & { album_visibility?: string | null; album_published?: boolean | null }) | null = null;
  let redirectToSlug: string | null = null;

  try {
    if (isUuidLike(cleanId)) {
      row = await dbQueryOne<
        MediaGalleryItem & { album_visibility?: string | null; album_published?: boolean | null } & Record<string, unknown>
      >(
        `select mg.*, ma.visibility as album_visibility, ma.is_published as album_published
         from public.media_gallery mg
         left join public.media_albums ma on ma.id = mg.album_id
         where mg.id = $1
         limit 1`,
        [cleanId]
      );
    } else {
      row = await dbQueryOne<
        MediaGalleryItem & { album_visibility?: string | null; album_published?: boolean | null } & Record<string, unknown>
      >(
        `select mg.*, ma.visibility as album_visibility, ma.is_published as album_published
         from public.media_gallery mg
         left join public.media_albums ma on ma.id = mg.album_id
         where lower(mg.custom_slug) = lower($1)
         limit 1`,
        [cleanId]
      );

      if (!row) {
        const entityKind = expectedType === 'image' ? 'photo' : 'video';
        const hist = await dbQueryOne<{ entity_id: string }>(
          `select entity_id from public.media_slug_history
           where entity_type = $1 and lower(old_slug) = lower($2)
           order by created_at desc
           limit 1`,
          [entityKind, cleanId]
        );
        if (hist?.entity_id) {
          row = await dbQueryOne<
            MediaGalleryItem & { album_visibility?: string | null; album_published?: boolean | null } & Record<string, unknown>
          >(
            `select mg.*, ma.visibility as album_visibility, ma.is_published as album_published
             from public.media_gallery mg
             left join public.media_albums ma on ma.id = mg.album_id
             where mg.id = $1
             limit 1`,
            [hist.entity_id]
          );
          if (row) {
            redirectToSlug = row.custom_slug || row.id;
          }
        }
      }
    }
  } catch {
    return {
      status: 'not_found',
      user,
      visibility: 'unpublished',
      canView: false,
      canShare: false,
      canDownload: false,
      item: null,
    };
  }

  if (!row) {
    return {
      status: 'not_found',
      user,
      visibility: 'unpublished',
      canView: false,
      canShare: false,
      canDownload: false,
      item: null,
    };
  }

  const isLeader = isLeadershipRole(user?.role);
  const itemVis = resolveVisibilityMode(row.visibility, row.is_published);
  const albumVis = row.album_id ? resolveVisibilityMode(row.album_visibility, row.album_published) : 'published';

  const effectiveVis: MediaVisibilityStatus =
    itemVis === 'unpublished' || albumVis === 'unpublished'
      ? 'unpublished'
      : itemVis === 'leaders_only' || albumVis === 'leaders_only'
      ? 'leaders_only'
      : itemVis === 'members_only' || albumVis === 'members_only'
      ? 'members_only'
      : 'published';

  let canView = false;
  let status: MediaAccessResolution['status'] = 'forbidden';

  if (isLeader) {
    canView = true;
    status = 'ok';
  } else if (effectiveVis === 'published') {
    canView = true;
    status = 'ok';
  } else if (effectiveVis === 'members_only') {
    canView = Boolean(user);
    status = canView ? 'ok' : 'auth_required';
  } else {
    canView = false;
    status = user ? 'forbidden' : 'auth_required';
  }

  const canShare = isLeader || (row.allow_share !== false && effectiveVis !== 'unpublished' && effectiveVis !== 'leaders_only');
  const canDownload = canView && (isLeader || row.allow_download !== false);

  if (!canView) {
    const safeStub: MediaGalleryItem = {
      id: row.id,
      album_id: row.album_id || null,
      title: effectiveVis === 'members_only' ? 'Members-Only Ministry Media' : 'Restricted Ministry Media',
      category: row.category,
      media_type: row.media_type,
      media_url: '',
      thumbnail_url: null,
      caption: null,
      media_date: row.media_date,
      is_published: row.is_published,
      custom_slug: row.custom_slug || null,
      visibility: effectiveVis,
      allow_share: canShare,
      allow_download: false,
    };
    return {
      status,
      user,
      visibility: effectiveVis,
      canView: false,
      canShare,
      canDownload: false,
      item: safeStub,
      redirectToSlug,
    };
  }

  return {
    status: 'ok',
    user,
    visibility: effectiveVis,
    canView: true,
    canShare,
    canDownload,
    item: row,
    redirectToSlug,
  };
}

export async function getAlbumWithAccess(identifier: string): Promise<AlbumAccessResolution> {
  const user = await getSessionUserProfile();
  const cleanId = decodeURIComponent(String(identifier || '').trim());
  if (!isDatabaseConfigured() || !cleanId) {
    return {
      status: 'not_found',
      user,
      visibility: 'unpublished',
      canView: false,
      canShare: false,
      canDownload: false,
      album: null,
      photos: [],
    };
  }

  let album: (MediaAlbumItem & Record<string, unknown>) | null = null;
  let redirectToSlug: string | null = null;

  try {
    if (isUuidLike(cleanId)) {
      album = await dbQueryOne<MediaAlbumItem & Record<string, unknown>>(
        `select * from public.media_albums where id = $1 limit 1`,
        [cleanId]
      );
    } else {
      album = await dbQueryOne<MediaAlbumItem & Record<string, unknown>>(
        `select * from public.media_albums where lower(custom_slug) = lower($1) limit 1`,
        [cleanId]
      );
      if (!album) {
        const hist = await dbQueryOne<{ entity_id: string }>(
          `select entity_id from public.media_slug_history
           where entity_type = 'album' and lower(old_slug) = lower($1)
           order by created_at desc
           limit 1`,
          [cleanId]
        );
        if (hist?.entity_id) {
          album = await dbQueryOne<MediaAlbumItem & Record<string, unknown>>(
            `select * from public.media_albums where id = $1 limit 1`,
            [hist.entity_id]
          );
          if (album) {
            redirectToSlug = album.custom_slug || album.id;
          }
        }
      }
    }
  } catch {
    return {
      status: 'not_found',
      user,
      visibility: 'unpublished',
      canView: false,
      canShare: false,
      canDownload: false,
      album: null,
      photos: [],
    };
  }

  if (!album) {
    return {
      status: 'not_found',
      user,
      visibility: 'unpublished',
      canView: false,
      canShare: false,
      canDownload: false,
      album: null,
      photos: [],
    };
  }

  const isLeader = isLeadershipRole(user?.role);
  const visibility = resolveVisibilityMode(album.visibility, album.is_published);

  let canView = false;
  let status: AlbumAccessResolution['status'] = 'forbidden';
  if (isLeader) {
    canView = true;
    status = 'ok';
  } else if (visibility === 'published') {
    canView = true;
    status = 'ok';
  } else if (visibility === 'members_only') {
    canView = Boolean(user);
    status = canView ? 'ok' : 'auth_required';
  } else {
    canView = false;
    status = user ? 'forbidden' : 'auth_required';
  }

  const canShare = isLeader || (album.allow_share !== false && visibility !== 'unpublished' && visibility !== 'leaders_only');
  const canDownload = canView && (isLeader || album.allow_download !== false);

  if (!canView) {
    const safeStub: MediaAlbumItem = {
      id: album.id,
      title: visibility === 'members_only' ? 'Members-Only Group Photos Album' : 'Restricted Group Album',
      description: null,
      event_name: null,
      album_date: album.album_date,
      category: album.category,
      cover_url: null,
      is_published: album.is_published,
      custom_slug: album.custom_slug || null,
      visibility,
      allow_share: canShare,
      allow_download: false,
    };
    return {
      status,
      user,
      visibility,
      canView: false,
      canShare,
      canDownload: false,
      album: safeStub,
      photos: [],
      redirectToSlug,
    };
  }

  const rawPhotos = await dbQuery<MediaGalleryItem & Record<string, unknown>>(
    `select * from public.media_gallery where album_id = $1 order by media_date desc, created_at desc`,
    [album.id]
  );

  const visiblePhotos = isLeader
    ? rawPhotos
    : rawPhotos.filter((p) => {
        const pVis = resolveVisibilityMode(p.visibility, p.is_published);
        if (pVis === 'unpublished' || pVis === 'leaders_only' || p.is_published !== true) return false;
        if (pVis === 'members_only' && !user) return false;
        return true;
      });

  return {
    status: 'ok',
    user,
    visibility,
    canView: true,
    canShare,
    canDownload,
    album,
    photos: visiblePhotos,
    redirectToSlug,
  };
}

export async function getSermonWithAccess(identifier: string): Promise<SermonAccessResolution> {
  const user = await getSessionUserProfile();
  const cleanId = decodeURIComponent(String(identifier || '').trim());
  if (!isDatabaseConfigured() || !cleanId) {
    return { status: 'not_found', user, visibility: 'unpublished', canView: false, sermon: null };
  }

  let sermon: (SermonItem & Record<string, unknown>) | null = null;
  let redirectToSlug: string | null = null;

  try {
    if (isUuidLike(cleanId)) {
      sermon = await dbQueryOne<SermonItem & Record<string, unknown>>(
        `select * from public.sermons where id = $1 limit 1`,
        [cleanId]
      );
    } else {
      sermon = await dbQueryOne<SermonItem & Record<string, unknown>>(
        `select * from public.sermons where lower(custom_slug) = lower($1) limit 1`,
        [cleanId]
      );
      if (!sermon) {
        const hist = await dbQueryOne<{ entity_id: string }>(
          `select entity_id from public.media_slug_history
           where entity_type = 'sermon' and lower(old_slug) = lower($1)
           order by created_at desc
           limit 1`,
          [cleanId]
        );
        if (hist?.entity_id) {
          sermon = await dbQueryOne<SermonItem & Record<string, unknown>>(
            `select * from public.sermons where id = $1 limit 1`,
            [hist.entity_id]
          );
          if (sermon) {
            redirectToSlug = sermon.custom_slug || sermon.id;
          }
        }
      }
    }
  } catch {
    return { status: 'not_found', user, visibility: 'unpublished', canView: false, sermon: null };
  }

  if (!sermon) {
    return { status: 'not_found', user, visibility: 'unpublished', canView: false, sermon: null };
  }

  const isLeader = isLeadershipRole(user?.role);
  const visibility = resolveVisibilityMode(sermon.visibility, true);
  if (isLeader || visibility === 'published') {
    return { status: 'ok', user, visibility, canView: true, sermon, redirectToSlug };
  }
  if (visibility === 'members_only' && user) {
    return { status: 'ok', user, visibility, canView: true, sermon, redirectToSlug };
  }
  return {
    status: user ? 'forbidden' : 'auth_required',
    user,
    visibility,
    canView: false,
    sermon: null,
    redirectToSlug,
  };
}
