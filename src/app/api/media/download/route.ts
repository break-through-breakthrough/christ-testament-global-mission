import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getSessionUserProfile } from '@/lib/auth-server';
import { getCloudinaryDownloadUrl, optimizeCloudinaryUrl, sanitizeDownloadFilename } from '@/lib/cloudinary-url';
import { resolveVisibilityMode } from '@/lib/media-server';
import { canAccessStudio } from '@/lib/permissions';
import { createStoredZip } from '@/lib/zip';
import type { MediaAlbumItem, MediaGalleryItem } from '@/lib/types';

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const albumId = searchParams.get('albumId');
  const qualityParam = searchParams.get('quality') as
    | '360p'
    | '480p'
    | '720p'
    | '1080p'
    | 'compressed'
    | null;

  const profile = await getSessionUserProfile();
  if (!profile) {
    return NextResponse.json(
      { error: 'Sign in to download this photo. Only registered CTGM members can download photographs.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
  const isLeader = canAccessStudio(profile);

  // Entire Group Photo Album ZIP download
  if (albumId) {
    const album = await dbQueryOne<MediaAlbumItem & Record<string, unknown>>(
      `select * from public.media_albums where id = $1 limit 1`,
      [albumId]
    );
    if (!album) {
      return NextResponse.json({ error: 'Album not found.' }, { status: 404 });
    }
    const albVis = resolveVisibilityMode(album.visibility, album.is_published);
    if (!isLeader) {
      if (albVis === 'unpublished' || albVis === 'leaders_only' || !album.is_published) {
        return NextResponse.json({ error: 'This album is not publicly available.' }, { status: 403 });
      }
      if (albVis === 'members_only' && !profile) {
        return NextResponse.json({ error: 'Please sign in to download members-only albums.' }, { status: 401 });
      }
    }
    if (!isLeader && album.allow_download === false) {
      return NextResponse.json({ error: 'Downloading is disabled for this album.' }, { status: 403 });
    }

    const photos = await dbQuery<MediaGalleryItem & Record<string, unknown>>(
      `select * from public.media_gallery
       where album_id = $1 and media_type = 'image'
       order by media_date desc, created_at asc
       limit 45`,
      [albumId]
    );
    const allowedPhotos = photos.filter((p) => {
      if (!isLeader) {
        const pVis = resolveVisibilityMode(p.visibility, p.is_published);
        if (pVis === 'unpublished' || pVis === 'leaders_only' || !p.is_published) return false;
        if (pVis === 'members_only' && !profile) return false;
        if (p.allow_download === false) return false;
      }
      return Boolean(p.media_url);
    });

    if (allowedPhotos.length === 0) {
      return NextResponse.json({ error: 'No downloadable photos available in this album.' }, { status: 404 });
    }

    const entries: Array<{ name: string; data: Uint8Array }> = [];
    const usedNames = new Set<string>();

    for (let i = 0; i < allowedPhotos.length; i++) {
      const p = allowedPhotos[i];
      const src = p.media_url.includes('res.cloudinary.com')
        ? optimizeCloudinaryUrl(p.media_url, { width: 2000 })
        : p.media_url;
      try {
        const imgRes = await fetch(src);
        if (!imgRes.ok) continue;
        const arrBuf = await imgRes.arrayBuffer();
        let baseName = sanitizeDownloadFilename(p.title, `Photo_${i + 1}`);
        let candidate = `${baseName}.jpg`;
        let counter = 2;
        while (usedNames.has(candidate)) {
          candidate = `${baseName}_${counter}.jpg`;
          counter++;
        }
        usedNames.add(candidate);
        entries.push({ name: candidate, data: new Uint8Array(arrBuf) });
      } catch {
        // Skip unreachable photo cleanly
      }
    }

    if (entries.length === 0) {
      return NextResponse.json({ error: 'Unable to fetch album photos for download.' }, { status: 502 });
    }

    const zipBuffer = createStoredZip(entries);
    const zipFilename = `${sanitizeDownloadFilename(album.title, 'CTGM_Album')}.zip`;
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${zipFilename}"`,
        'Content-Length': String(zipBuffer.length),
        'Cache-Control': 'no-store',
      },
    });
  }

  if (!id) {
    return NextResponse.json({ error: 'Media id or albumId is required.' }, { status: 400 });
  }

  const item = await dbQueryOne<
    MediaGalleryItem & {
      album_published?: boolean | null;
      album_visibility?: string | null;
      album_allow_download?: boolean | null;
    } & Record<string, unknown>
  >(
    `select mg.*,
            ma.is_published as album_published,
            ma.visibility as album_visibility,
            ma.allow_download as album_allow_download
     from public.media_gallery mg
     left join public.media_albums ma on ma.id = mg.album_id
     where mg.id = $1
     limit 1`,
    [id]
  );

  if (!item) {
    return NextResponse.json({ error: 'Media item not found.' }, { status: 404 });
  }

  const itemVis = resolveVisibilityMode(item.visibility, item.is_published);
  const albumVis = item.album_id
    ? resolveVisibilityMode(item.album_visibility, item.album_published)
    : 'published';

  // 1. Check viewing permission first (taking stricter of item and parent album visibility)
  if (!isLeader) {
    if (
      itemVis === 'unpublished' ||
      itemVis === 'leaders_only' ||
      !item.is_published ||
      albumVis === 'unpublished' ||
      albumVis === 'leaders_only'
    ) {
      return NextResponse.json({ error: 'This media item is not publicly available.' }, { status: 403 });
    }
    if ((itemVis === 'members_only' || albumVis === 'members_only') && !profile) {
      return NextResponse.json({ error: 'Please sign in to access members-only media.' }, { status: 401 });
    }
  }

  // 2. Enforce download permission independently of viewing permission
  if (!isLeader && (item.allow_download === false || (item.album_id && item.album_allow_download === false))) {
    return NextResponse.json(
      { error: 'Downloading is disabled for this media item by CTGM administration.' },
      { status: 403 }
    );
  }

  const sourceUrl = String(item.media_url || '').trim();
  if (!sourceUrl) {
    return NextResponse.json({ error: 'Media file URL is missing.' }, { status: 404 });
  }

  // Cloudinary URL:
  // - For PHOTOS, proxy the optimized image bytes through this authenticated route so
  //   no raw Cloudinary download URL is exposed to the client.
  // - For VIDEOS, redirect with fl_attachment to avoid serverless payload/timeout limits.
  if (sourceUrl.includes('res.cloudinary.com')) {
    if (item.media_type === 'image') {
      const optimizedImageUrl = optimizeCloudinaryUrl(sourceUrl, { width: 2000 }) || sourceUrl;
      const photoFileName = `${sanitizeDownloadFilename(item.title, 'CTGM_Photo')}.jpg`;
      try {
        const imgRes = await fetch(optimizedImageUrl);
        if (!imgRes.ok || !imgRes.body) {
          return NextResponse.json({ error: 'Could not retrieve photograph for download.' }, { status: 502 });
        }
        return new NextResponse(imgRes.body, {
          status: 200,
          headers: {
            'Content-Type': imgRes.headers.get('content-type') || 'image/jpeg',
            'Content-Disposition': `attachment; filename="${photoFileName}"`,
            'Cache-Control': 'private, no-store',
          },
        });
      } catch {
        return NextResponse.json({ error: 'Photo download transfer failed.' }, { status: 502 });
      }
    }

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
        'Cache-Control': 'private, no-store',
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
