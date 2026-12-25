import { NextResponse } from 'next/server';
import { getSessionUserProfile, writeAuditLog } from '@/lib/auth-server';
import { hasPermission, isLeadershipRole } from '@/lib/permissions';
import {
  CLOUDINARY_IMAGE_INCOMING_TRANSFORMATION,
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
} from '@/lib/cloudinary';

const ALLOWED_BUCKETS = new Set(['logos', 'event-posters', 'media-gallery', 'receipts', 'avatars', 'documents', 'daily-posts']);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
]);
const ALLOWED_VIDEO_EXT = /\.(mp4|mov|webm|m4v)$/i;
const ALLOWED_VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v']);
const ALLOWED_DOC_EXT = /\.(pdf|docx?|xlsx?|pptx?|csv|txt)$/i;
const MAX_IMAGE_OR_MEDIA_BYTES = 6 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

export async function POST(request: Request) {
  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      {
        error:
          'Cloudinary is not configured yet. Add CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET) in .env.local or Vercel Environment Variables.',
      },
      { status: 503 }
    );
  }

  const profile = await getSessionUserProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const bucket = String(formData.get('bucket') || 'media-gallery');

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
      hasPermission(profile, 'finance.manage') ||
      hasPermission(profile, 'updates.manage') ||
      hasPermission(profile, 'sermons.manage') ||
      hasPermission(profile, 'minutes.manage') ||
      hasPermission(profile, 'attendance.manage') ||
      hasPermission(profile, 'departments.manage') ||
      hasPermission(profile, 'users.manage');

    if (bucket !== 'avatars' && !canUploadNonAvatar) {
      return NextResponse.json({ error: 'Leadership or authorized upload permission is required.' }, { status: 403 });
    }

    if (!file) {
      return NextResponse.json({ error: 'No file selected.' }, { status: 400 });
    }

    const isDocFile =
      (bucket === 'documents' || bucket === 'receipts') &&
      (file.type === 'application/pdf' ||
        file.type.includes('word') ||
        file.type.includes('excel') ||
        file.type.includes('spreadsheet') ||
        file.type.includes('powerpoint') ||
        file.type.includes('presentation') ||
        ALLOWED_DOC_EXT.test(file.name));
    const isImage = ALLOWED_IMAGE_TYPES.has(file.type) || ALLOWED_IMAGE_EXT.test(file.name);
    const isVideo =
      (bucket === 'media-gallery' || bucket === 'daily-posts') &&
      (ALLOWED_VIDEO_TYPES.has(file.type) || ALLOWED_VIDEO_EXT.test(file.name));

    const maxAllowed = bucket === 'documents' ? MAX_DOCUMENT_BYTES : MAX_IMAGE_OR_MEDIA_BYTES;
    if (file.size > maxAllowed) {
      return NextResponse.json(
        { error: `File exceeds the ${bucket === 'documents' ? '20 MB' : '6 MB'} upload limit.` },
        { status: 400 }
      );
    }

    if (!isImage && !isDocFile && !isVideo) {
      return NextResponse.json(
        {
          error:
            'Unsupported file format. Supported: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, JPEG, PNG, WebP, MP4, MOV, WebM.',
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadBufferToCloudinary({
      buffer,
      fileName: file.name || `upload-${Date.now()}.${isVideo ? 'mp4' : isDocFile ? 'pdf' : 'jpg'}`,
      mimeType: file.type || (isDocFile ? 'application/octet-stream' : isVideo ? 'video/mp4' : 'image/jpeg'),
      folder: bucket,
    });

    await writeAuditLog({
      actor: profile,
      action: isVideo ? 'VIDEO_UPLOADED_CLOUDINARY' : 'FILE_UPLOADED_CLOUDINARY',
      targetTable: 'cloudinary',
      targetId: uploaded.publicId,
      details: {
        folder: bucket,
        fileName: file.name,
        size: file.size,
        resourceType: uploaded.resourceType,
        compressionApplied: uploaded.resourceType === 'image' ? CLOUDINARY_IMAGE_INCOMING_TRANSFORMATION : 'none',
      },
    });

    return NextResponse.json({
      url: uploaded.secureUrl,
      path: uploaded.publicId,
      public_id: uploaded.publicId,
      secure_url: uploaded.secureUrl,
      resource_type: uploaded.resourceType,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Cloudinary upload failed.' },
      { status: 500 }
    );
  }
}
