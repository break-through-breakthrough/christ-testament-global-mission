import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import {
  buildVideoVariantsForMetadata,
  getCloudinaryVideoThumbnailUrl,
} from '@/lib/cloudinary-url';
import { canRectifyExisting, hasPermission } from '@/lib/permissions';

// POST: Upload/save multiple photos or videos into private/published management cleanly
export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured yet.' }, { status: 503 });
  }

  const auth = await requirePermission('media.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await request.json();
    let albumId = body.album_id ? String(body.album_id) : null;
    const newAlbum = body.new_album as
      | {
          title?: string;
          description?: string;
          event_name?: string;
          album_date?: string;
          category?: string;
          visibility?: 'published' | 'members_only' | 'leaders_only' | 'unpublished';
          allow_share?: boolean;
          allow_download?: boolean;
        }
      | undefined;
    const rawItems = Array.isArray(body.items)
      ? body.items
      : Array.isArray(body.photos)
      ? body.photos
      : [];

    const items = rawItems as Array<{
      title?: string;
      category?: string;
      media_type?: 'image' | 'video';
      media_url?: string;
      thumbnail_url?: string;
      cloudinary_public_id?: string;
      platform?: string;
      caption?: string;
      media_date?: string;
      is_published?: boolean;
      allow_share?: boolean;
      allow_download?: boolean;
      visibility?: 'published' | 'members_only' | 'leaders_only' | 'unpublished';
      processing_status?: 'uploading' | 'processing' | 'ready' | 'failed';
      compression_summary?: string;
      duration_seconds?: number;
      width?: number;
      height?: number;
      file_bytes?: number;
      format?: string;
    }>;

    if (items.length === 0) {
      return NextResponse.json({ error: 'Select at least one uploaded photo or video to save.' }, { status: 400 });
    }

    const actorUuid = getActorUuid(auth.profile);
    const today = new Date().toISOString().slice(0, 10);

    if (!albumId && newAlbum?.title?.trim()) {
      const firstCover =
        items.find((p) => p.thumbnail_url)?.thumbnail_url ||
        items.find((p) => p.media_type !== 'video' && p.media_url)?.media_url ||
        null;
      const albVis = newAlbum.visibility || 'unpublished';
      const albPub = albVis === 'published' || albVis === 'members_only';
      const createdAlbum = await dbQueryOne<{ id: string }>(
        `insert into public.media_albums (title, description, event_name, album_date, category, cover_url, is_published, visibility, allow_share, allow_download, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         returning id`,
        [
          newAlbum.title.trim(),
          newAlbum.description?.trim() || null,
          newAlbum.event_name?.trim() || null,
          newAlbum.album_date || today,
          newAlbum.category || 'Evangelism',
          firstCover,
          albPub,
          albVis,
          newAlbum.allow_share !== false,
          newAlbum.allow_download !== false,
          actorUuid,
        ]
      );
      albumId = createdAlbum?.id || null;
    }

    const validItems = items.filter((p) => p.media_url && String(p.media_url).trim() !== '');
    if (validItems.length === 0) {
      return NextResponse.json({ error: 'No valid media URLs were provided.' }, { status: 400 });
    }

    const params: unknown[] = [];
    const valuesSql = validItems
      .map((p, idx) => {
        const isVideo = p.media_type === 'video';
        const url = String(p.media_url).trim();
        const visibility =
          p.visibility || (p.is_published === true ? 'published' : 'unpublished');
        const isPublished = visibility === 'published' || visibility === 'members_only';
        const allowShare = p.allow_share !== false;
        const allowDownload = p.allow_download !== false;
        const autoThumb = isVideo
          ? p.thumbnail_url || getCloudinaryVideoThumbnailUrl(url) || null
          : p.thumbnail_url || null;
        const heightNum = typeof p.height === 'number' && Number.isFinite(p.height) ? Math.round(p.height) : null;
        const widthNum = typeof p.width === 'number' && Number.isFinite(p.width) ? Math.round(p.width) : null;
        const bytesNum = typeof p.file_bytes === 'number' && Number.isFinite(p.file_bytes) ? Math.round(p.file_bytes) : null;
        const durNum = typeof p.duration_seconds === 'number' && Number.isFinite(p.duration_seconds) ? p.duration_seconds : null;
        const variants = isVideo ? buildVideoVariantsForMetadata(url, heightNum) : {};

        const base = params.length;
        params.push(
          albumId,
          (p.title || newAlbum?.title || `${isVideo ? 'Ministry Video' : 'Ministry Photo'} ${idx + 1}`).trim(),
          p.category || newAlbum?.category || 'Evangelism',
          isVideo ? 'video' : 'image',
          url,
          autoThumb,
          p.cloudinary_public_id || null,
          p.platform || (isVideo && url.includes('res.cloudinary.com') ? 'Cloudinary Optimized' : null),
          p.caption || null,
          p.media_date || newAlbum?.album_date || today,
          isPublished,
          allowShare,
          allowDownload,
          visibility,
          p.processing_status || 'ready',
          p.compression_summary ||
            (isVideo
              ? 'H.264 MP4 compressed + adaptive multi-resolution variants'
              : 'Cloudinary compressed (q_auto, max 2000px limit)'),
          durNum,
          widthNum,
          heightNum,
          bytesNum,
          p.format || null,
          JSON.stringify(variants),
          actorUuid
        );
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13},$${base + 14},$${base + 15},$${base + 16},$${base + 17},$${base + 18},$${base + 19},$${base + 20},$${base + 21},$${base + 22}::jsonb,$${base + 23})`;
      })
      .join(', ');

    const inserted = await dbQuery(
      `insert into public.media_gallery
         (album_id, title, category, media_type, media_url, thumbnail_url, cloudinary_public_id, platform, caption, media_date, is_published, allow_share, allow_download, visibility, processing_status, compression_summary, duration_seconds, width, height, file_bytes, format, video_variants, created_by)
       values ${valuesSql}
       returning *`,
      params
    );

    const firstAlbumCover =
      validItems.find((i) => i.thumbnail_url)?.thumbnail_url ||
      validItems.find((i) => i.media_type !== 'video' && i.media_url)?.media_url;
    if (albumId && firstAlbumCover) {
      await dbQuery(
        `update public.media_albums set cover_url = coalesce(cover_url, $1), updated_at = now() where id = $2`,
        [firstAlbumCover, albumId]
      );
    }

    await writeAuditLog({
      actor: auth.profile,
      action: 'MEDIA_BULK_ITEMS_UPLOADED',
      targetTable: 'media_gallery',
      targetId: albumId || '',
      details: { count: inserted.length, albumId },
    });

    return NextResponse.json({ albumId, insertedCount: inserted.length, photos: inserted, items: inserted }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save uploaded media to Neon.' },
      { status: 400 }
    );
  }
}

// PATCH: Bulk publish, unpublish, download toggle, visibility, move album, or delete
export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requirePermission('media.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!hasPermission(auth.profile, 'media.manage') && !canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      { error: 'Media management authorization is required.' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const action = String(body.action || '');
  const itemIds = Array.isArray(body.photo_ids)
    ? body.photo_ids.map(String).filter(Boolean)
    : Array.isArray(body.item_ids)
    ? body.item_ids.map(String).filter(Boolean)
    : [];
  if (itemIds.length === 0) {
    return NextResponse.json({ error: 'Select at least one media item.' }, { status: 400 });
  }

  if (action === 'publish' || action === 'unpublish') {
    const pub = action === 'publish';
    const vis = pub ? 'published' : 'unpublished';
    await dbQuery(
      `update public.media_gallery set is_published = $1, visibility = $2 where id = any($3::uuid[])`,
      [pub, vis, itemIds]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: pub ? 'MEDIA_BULK_PUBLISHED' : 'MEDIA_BULK_UNPUBLISHED',
      targetTable: 'media_gallery',
      details: { count: itemIds.length },
    });
    return NextResponse.json({ ok: true, count: itemIds.length, is_published: pub });
  }

  if (action === 'enable_download' || action === 'disable_download') {
    const allow = action === 'enable_download';
    await dbQuery(
      `update public.media_gallery set allow_download = $1 where id = any($2::uuid[])`,
      [allow, itemIds]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: allow ? 'MEDIA_BULK_DOWNLOAD_ENABLED' : 'MEDIA_BULK_DOWNLOAD_DISABLED',
      targetTable: 'media_gallery',
      details: { count: itemIds.length },
    });
    return NextResponse.json({ ok: true, count: itemIds.length, allow_download: allow });
  }

  if (action === 'enable_share' || action === 'disable_share') {
    const allow = action === 'enable_share';
    await dbQuery(
      `update public.media_gallery set allow_share = $1 where id = any($2::uuid[])`,
      [allow, itemIds]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: allow ? 'MEDIA_BULK_SHARE_ENABLED' : 'MEDIA_BULK_SHARE_DISABLED',
      targetTable: 'media_gallery',
      details: { count: itemIds.length },
    });
    return NextResponse.json({ ok: true, count: itemIds.length, allow_share: allow });
  }

  if (action === 'set_visibility') {
    const vis = String(body.visibility || 'published');
    const pub = vis === 'published' || vis === 'members_only';
    await dbQuery(
      `update public.media_gallery set visibility = $1, is_published = $2 where id = any($3::uuid[])`,
      [vis, pub, itemIds]
    );
    return NextResponse.json({ ok: true, count: itemIds.length, visibility: vis });
  }

  if (action === 'move_album') {
    const targetAlbumId = body.album_id ? String(body.album_id) : null;
    await dbQuery(
      `update public.media_gallery set album_id = $1 where id = any($2::uuid[])`,
      [targetAlbumId, itemIds]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: 'MEDIA_BULK_MOVED_ALBUM',
      targetTable: 'media_gallery',
      targetId: targetAlbumId || '',
      details: { count: itemIds.length },
    });
    return NextResponse.json({ ok: true, count: itemIds.length });
  }

  if (action === 'delete') {
    await dbQuery(`delete from public.media_gallery where id = any($1::uuid[])`, [itemIds]);
    await writeAuditLog({
      actor: auth.profile,
      action: 'MEDIA_BULK_DELETED',
      targetTable: 'media_gallery',
      details: { count: itemIds.length },
    });
    return NextResponse.json({ ok: true, count: itemIds.length });
  }

  return NextResponse.json({ error: 'Unsupported bulk media action.' }, { status: 400 });
}
