import { NextResponse } from 'next/server';
import { getSessionUserProfile } from '@/lib/auth-server';
import {
  createDirectCloudinaryUploadSignature,
  isCloudinaryConfigured,
} from '@/lib/cloudinary';
import { hasPermission, isLeadershipRole } from '@/lib/permissions';

const ALLOWED_BUCKETS = new Set(['logos', 'event-posters', 'media-gallery', 'avatars']);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const ALLOWED_VIDEO_EXT = /\.(mp4|mov|webm|m4v|3gp)$/i;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB photo limit
const MAX_VIDEO_BYTES = 150 * 1024 * 1024; // 150 MB direct-to-Cloudinary video limit (Free Cloudinary plan cap is 100 MB)

export async function POST(request: Request) {
  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      {
        error:
          'Cloudinary is not configured yet. Add CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) in Vercel Environment Variables.',
      },
      { status: 503 }
    );
  }

  const profile = await getSessionUserProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const bucket = String(body.bucket || 'media-gallery');
    const fileName = String(body.fileName || '');
    const mimeType = String(body.mimeType || '');
    const fileSize = Number(body.fileSize || 0);

    if (!ALLOWED_BUCKETS.has(bucket)) {
      return NextResponse.json({ error: 'Invalid upload folder.' }, { status: 400 });
    }

    const canUploadNonAvatar =
      isLeadershipRole(profile.role) ||
      hasPermission(profile, 'media.manage') ||
      hasPermission(profile, 'impact.manage') ||
      hasPermission(profile, 'events.manage') ||
      hasPermission(profile, 'leaders.manage') ||
      hasPermission(profile, 'projects.manage') ||
      hasPermission(profile, 'org.manage') ||
      hasPermission(profile, 'finance.manage');

    if (bucket !== 'avatars' && !canUploadNonAvatar) {
      return NextResponse.json({ error: 'Leadership or media upload permission is required.' }, { status: 403 });
    }

    const isVideo =
      bucket === 'media-gallery' &&
      (mimeType.startsWith('video/') || ALLOWED_VIDEO_EXT.test(fileName));
    const isImage =
      mimeType.startsWith('image/') || ALLOWED_IMAGE_EXT.test(fileName);

    if (!isImage && !isVideo) {
      return NextResponse.json(
        {
          error:
            'Unsupported format. Photos must be JPG, JPEG, PNG, or WebP; videos must be MP4, MOV, or WebM.',
        },
        { status: 400 }
      );
    }

    if (isImage && fileSize > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Photograph exceeds the 6 MB maximum upload limit.' }, { status: 400 });
    }
    if (isVideo && fileSize > MAX_VIDEO_BYTES) {
      return NextResponse.json({ error: 'Video exceeds the 150 MB direct upload limit.' }, { status: 400 });
    }

    const signed = createDirectCloudinaryUploadSignature({
      folder: bucket,
      resourceType: isVideo ? 'video' : 'image',
    });

    return NextResponse.json({
      resourceType: isVideo ? 'video' : 'image',
      ...signed,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to prepare Cloudinary upload.' },
      { status: 500 }
    );
  }
}
