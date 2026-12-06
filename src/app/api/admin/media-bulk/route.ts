import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { canRectifyExisting } from '@/lib/permissions';

// POST: Upload/save multiple photos into the private/unpublished management area by default
export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured yet.' }, { status: 503 });
  }

  const auth = await requirePermission('media.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  let albumId = body.album_id ? String(body.album_id) : null;
  const newAlbum = body.new_album as
    | { title?: string; description?: string; album_date?: string; category?: string }
    | undefined;
  const photos = Array.isArray(body.photos)
    ? (body.photos as Array<{
        title?: string;
        category?: string;
        media_url?: string;
        caption?: string;
        media_date?: string;
      }>)
    : [];

  if (photos.length === 0) {
    return NextResponse.json({ error: 'Select at least one uploaded photo to save.' }, { status: 400 });
  }

  const actorUuid = getActorUuid(auth.profile);
  const today = new Date().toISOString().slice(0, 10);

  if (!albumId && newAlbum?.title?.trim()) {
    const firstUrl = photos.find((p) => p.media_url)?.media_url || null;
    const createdAlbum = await dbQueryOne<{ id: string }>(
      `insert into public.media_albums (title, description, album_date, category, cover_url, is_published, created_by)
       values ($1,$2,$3,$4,$5,false,$6)
       returning id`,
      [
        newAlbum.title.trim(),
        newAlbum.description?.trim() || null,
        newAlbum.album_date || today,
        newAlbum.category || 'Evangelism',
        firstUrl,
        actorUuid,
      ]
    );
    albumId = createdAlbum?.id || null;
  }

  const validPhotos = photos.filter((p) => p.media_url && String(p.media_url).trim() !== '');
  if (validPhotos.length === 0) {
    return NextResponse.json({ error: 'No valid photo URLs were provided.' }, { status: 400 });
  }

  const params: unknown[] = [];
  const valuesSql = validPhotos
    .map((p, idx) => {
      const base = params.length;
      params.push(
        albumId,
        (p.title || newAlbum?.title || `Ministry Photo ${idx + 1}`).trim(),
        p.category || newAlbum?.category || 'Evangelism',
        p.media_url,
        p.caption || null,
        p.media_date || newAlbum?.album_date || today,
        actorUuid
      );
      return `($${base + 1},$${base + 2},$${base + 3},'image',$${base + 4},$${base + 5},$${base + 6},false,$${base + 7})`;
    })
    .join(', ');

  const inserted = await dbQuery(
    `insert into public.media_gallery
       (album_id, title, category, media_type, media_url, caption, media_date, is_published, created_by)
     values ${valuesSql}
     returning *`,
    params
  );

  if (albumId && validPhotos[0]?.media_url) {
    await dbQuery(
      `update public.media_albums set cover_url = coalesce(cover_url, $1), updated_at = now() where id = $2`,
      [validPhotos[0].media_url, albumId]
    );
  }

  await writeAuditLog({
    actor: auth.profile,
    action: 'MEDIA_BULK_PHOTOS_UPLOADED',
    targetTable: 'media_gallery',
    targetId: albumId || '',
    details: { count: inserted.length, albumId, is_published: false },
  });

  return NextResponse.json({ albumId, insertedCount: inserted.length, photos: inserted }, { status: 201 });
}

// PATCH: Bulk publish, unpublish, move photos to another album, or delete selected photos
export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requirePermission('media.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      { error: 'Only the Manager or a permitted leader can publish, move, edit, or delete gallery photos.' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const action = String(body.action || '');
  const photoIds = Array.isArray(body.photo_ids) ? body.photo_ids.map(String).filter(Boolean) : [];
  if (photoIds.length === 0) {
    return NextResponse.json({ error: 'Select at least one photo.' }, { status: 400 });
  }

  if (action === 'publish' || action === 'unpublish') {
    const pub = action === 'publish';
    await dbQuery(
      `update public.media_gallery set is_published = $1 where id = any($2::uuid[])`,
      [pub, photoIds]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: pub ? 'MEDIA_BULK_PUBLISHED' : 'MEDIA_BULK_UNPUBLISHED',
      targetTable: 'media_gallery',
      details: { count: photoIds.length },
    });
    return NextResponse.json({ ok: true, count: photoIds.length, is_published: pub });
  }

  if (action === 'move_album') {
    const targetAlbumId = body.album_id ? String(body.album_id) : null;
    await dbQuery(
      `update public.media_gallery set album_id = $1 where id = any($2::uuid[])`,
      [targetAlbumId, photoIds]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: 'MEDIA_BULK_MOVED_ALBUM',
      targetTable: 'media_gallery',
      targetId: targetAlbumId || '',
      details: { count: photoIds.length },
    });
    return NextResponse.json({ ok: true, count: photoIds.length });
  }

  if (action === 'delete') {
    await dbQuery(`delete from public.media_gallery where id = any($1::uuid[])`, [photoIds]);
    await writeAuditLog({
      actor: auth.profile,
      action: 'MEDIA_BULK_DELETED',
      targetTable: 'media_gallery',
      details: { count: photoIds.length },
    });
    return NextResponse.json({ ok: true, count: photoIds.length });
  }

  return NextResponse.json({ error: 'Unsupported bulk media action.' }, { status: 400 });
}
