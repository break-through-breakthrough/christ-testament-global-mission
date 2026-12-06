import { NextResponse } from 'next/server';
import { getSessionUserProfile, writeAuditLog } from '@/lib/auth-server';
import { isLeadershipRole } from '@/lib/permissions';
import { isCloudinaryConfigured, uploadBufferToCloudinary } from '@/lib/cloudinary';

const ALLOWED_BUCKETS = new Set(['logos', 'event-posters', 'media-gallery', 'receipts', 'avatars']);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|heic|bmp)$/i;
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
]);
const MAX_BYTES = 4 * 1024 * 1024;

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

    if (bucket !== 'avatars' && !isLeadershipRole(profile.role)) {
      return NextResponse.json({ error: 'Leadership permission required for uploads.' }, { status: 403 });
    }

    if (!file) {
      return NextResponse.json({ error: 'No file selected.' }, { status: 400 });
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File exceeds 4 MB upload limit.' }, { status: 400 });
    }

    const isReceiptPdf =
      bucket === 'receipts' &&
      (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
    const isImage = ALLOWED_IMAGE_TYPES.has(file.type) || ALLOWED_IMAGE_EXT.test(file.name);

    if (!isImage && !isReceiptPdf) {
      return NextResponse.json(
        { error: 'Unsupported file format. Please upload JPG, PNG, WebP, or PDF (receipts).' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadBufferToCloudinary({
      buffer,
      fileName: file.name || `upload-${Date.now()}.jpg`,
      mimeType: file.type || (isReceiptPdf ? 'application/pdf' : 'image/jpeg'),
      folder: bucket,
    });

    await writeAuditLog({
      actor: profile,
      action: 'FILE_UPLOADED_CLOUDINARY',
      targetTable: 'cloudinary',
      targetId: uploaded.publicId,
      details: { folder: bucket, fileName: file.name, size: file.size },
    });

    return NextResponse.json({ url: uploaded.secureUrl, path: uploaded.publicId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Cloudinary photo upload failed.' },
      { status: 500 }
    );
  }
}
