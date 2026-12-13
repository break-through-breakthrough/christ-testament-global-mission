import { NextResponse } from 'next/server';
import { dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getSessionUserProfile } from '@/lib/auth-server';
import { getCloudinaryDownloadUrl, sanitizeDownloadFilename } from '@/lib/cloudinary-url';
import { canAccessStudio } from '@/lib/permissions';
import type { MediaGalleryItem } from '@/lib/types';

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const qualityParam = searchParams.get('quality') as
    | '360p'
    | '480p'
    | '720p'
    | '1080p'
    | 'compressed'
    | null;

  if (!id) {
    return NextResponse.json({ error: 'Media id is required.' }, { status: 400 });
  }

  const item = await dbQueryOne<
    MediaGalleryItem & { album_published?: boolean | null } & Record<string, unknown>
  >(
    `select mg.*, ma.is_published as album_published
     from public.media_gallery mg
     left join public.media_albums ma on ma.id = mg.album_id
     where mg.id = $1
     limit 1`,
    [id]
  );

  if (!item) {
    return NextResponse.json({ error: 'Media item not found.' }, { status: 404 });
  }

  const profile = await getSessionUserProfile();
  const isLeader = canAccessStudio(profile);
  const visibility = item.visibility || (item.is_published ? 'published' : 'unpublished');

  // 1. Check viewing permission first
  const albumHidden = Boolean(item.album_id) && item.album_published === false;
  if (!isLeader) {
    if (visibility === 'unpublished' || visibility === 'leaders_only' || !item.is_published || albumHidden) {
      return NextResponse.json({ error: 'This media item is not publicly available.' }, { status: 403 });
    }
    if (visibility === 'members_only' && !profile) {
      return NextResponse.json({ error: 'Please sign in to access members-only media.' }, { status: 401 });
    }
  }

  // 2. Enforce download permission independently of viewing permission
  if (item.allow_download === false) {
    return NextResponse.json(
      { error: 'Downloading is disabled for this media item by CTGM administration.' },
      { status: 403 }
    );
  }

  const sourceUrl = String(item.media_url || '').trim();
  if (!sourceUrl) {
    return NextResponse.json({ error: 'Media file URL is missing.' }, { status: 404 });
  }

  // Cloudinary URL -> redirect cleanly with fl_attachment:<meaningful_filename> + compression
  if (sourceUrl.includes('res.cloudinary.com')) {
    const attachmentUrl = getCloudinaryDownloadUrl({
      url: sourceUrl,
      title: item.title,
      mediaType: item.media_type,
      quality: qualityParam || 'compressed',
      originalHeight: item.height,
    });

    return NextResponse.redirect(attachmentUrl, {
      status: 302,
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  }

  // Fallback for external HTTPS media files
  if (!/^https?:\/\//i.test(sourceUrl)) {
    return NextResponse.json({ error: 'Unsupported media URL for download.' }, { status: 400 });
  }

  const ext = item.media_type === 'video' ? 'mp4' : 'jpg';
  const fileName = `${sanitizeDownloadFilename(item.title, item.media_type === 'video' ? 'CTGM_Video' : 'CTGM_Photo')}.${ext}`;
  try {
    const upstream = await fetch(sourceUrl);
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: 'Could not retrieve external media file for download.' }, { status: 502 });
    }
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || (item.media_type === 'video' ? 'video/mp4' : 'image/jpeg'),
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: 'Download transfer failed.' }, { status: 502 });
  }
}
