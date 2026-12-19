import { dbQuery, dbQueryOne, isDatabaseConfigured } from './db';
import { getSessionUserProfile } from './auth-server';
import { isLeadershipRole } from './permissions';
import type { MediaAlbumItem, MediaGalleryItem, MediaVisibilityStatus, UserProfile } from './types';

export interface MediaAccessResolution {
  status: 'ok' | 'auth_required' | 'forbidden' | 'not_found';
  user: UserProfile | null;
  visibility: MediaVisibilityStatus;
  canView: boolean;
  canShare: boolean;
  canDownload: boolean;
  item: MediaGalleryItem | null;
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

export async function getMediaItemWithAccess(id: string): Promise<MediaAccessResolution> {
  const user = await getSessionUserProfile();
  if (!isDatabaseConfigured() || !id) {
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
  try {
    row = await dbQueryOne<
      MediaGalleryItem & { album_visibility?: string | null; album_published?: boolean | null } & Record<string, unknown>
    >(
      `select mg.*, ma.visibility as album_visibility, ma.is_published as album_published
       from public.media_gallery mg
       left join public.media_albums ma on ma.id = mg.album_id
       where mg.id = $1
       limit 1`,
      [id]
    );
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

  // Effective restriction takes the stricter of item visibility and parent album visibility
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
    if (user) {
      canView = true;
      status = 'ok';
    } else {
      canView = false;
      status = 'auth_required';
    }
  } else {
    canView = false;
    status = user ? 'forbidden' : 'auth_required';
  }

  const canShare = isLeader || (row.allow_share !== false && effectiveVis !== 'unpublished' && effectiveVis !== 'leaders_only');
  const canDownload = canView && (isLeader || row.allow_download !== false);

  if (!canView) {
    // Strip sensitive media URLs and private descriptions whenever the viewer lacks access
    const safeStub: MediaGalleryItem = {
      id: row.id,
      album_id: row.album_id || null,
      title:
        effectiveVis === 'members_only'
          ? 'Members-Only Ministry Media'
          : 'Restricted Ministry Media',
      category: row.category,
      media_type: row.media_type,
      media_url: '',
      thumbnail_url: null,
      caption: null,
      media_date: row.media_date,
      is_published: row.is_published,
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
  };
}

export async function getAlbumWithAccess(albumId: string): Promise<AlbumAccessResolution> {
  const user = await getSessionUserProfile();
  if (!isDatabaseConfigured() || !albumId) {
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
  try {
    album = await dbQueryOne<MediaAlbumItem & Record<string, unknown>>(
      `select * from public.media_albums where id = $1 limit 1`,
      [albumId]
    );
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
    // Do NOT expose restricted album cover/photos or descriptions when unauthorized
    const safeStub: MediaAlbumItem = {
      id: album.id,
      title: visibility === 'members_only' ? 'Members-Only Group Photos Album' : 'Restricted Group Album',
      description: null,
      event_name: null,
      album_date: album.album_date,
      category: album.category,
      cover_url: null,
      is_published: album.is_published,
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
    };
  }

  const rawPhotos = await dbQuery<MediaGalleryItem & Record<string, unknown>>(
    `select * from public.media_gallery where album_id = $1 order by media_date desc, created_at desc`,
    [albumId]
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
  };
}
