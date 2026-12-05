import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getSessionUserProfile, writeAuditLog } from '@/lib/auth-server';
import { isLeadershipRole } from '@/lib/permissions';

const ALLOWED_BUCKETS = new Set(['logos', 'event-posters', 'media-gallery', 'receipts', 'avatars']);
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BYTES = 6 * 1024 * 1024;

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase Storage is not configured yet. Add Supabase keys in Environment Variables.' },
      { status: 503 }
    );
  }

  const profile = await getSessionUserProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const bucket = String(formData.get('bucket') || 'media-gallery');

  if (!ALLOWED_BUCKETS.has(bucket)) {
    return NextResponse.json({ error: 'Invalid upload bucket.' }, { status: 400 });
  }

  if (bucket !== 'avatars' && !isLeadershipRole(profile.role)) {
    return NextResponse.json({ error: 'Leadership permission required for uploads.' }, { status: 403 });
  }

  if (!file) {
    return NextResponse.json({ error: 'No file selected.' }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'File exceeds 6 MB maximum size.' }, { status: 400 });
  }

  const isReceiptPdf = bucket === 'receipts' && file.type === 'application/pdf';
  if (!ALLOWED_IMAGE_TYPES.has(file.type) && !isReceiptPdf) {
    return NextResponse.json(
      { error: 'Unsupported file format. Please upload JPG, JPEG, PNG, or WebP.' },
      { status: 400 }
    );
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  const filePath = `${profile.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const admin = createAdminSupabase();

  // Ensure bucket exists if SQL storage setup was skipped
  await admin.storage.createBucket(bucket, { public: bucket !== 'receipts' }).catch(() => {});

  const { error } = await admin.storage.from(bucket).upload(filePath, buffer, {
    contentType: file.type,
    upsert: false,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: urlData } = admin.storage.from(bucket).getPublicUrl(filePath);

  await writeAuditLog({
    actor: profile,
    action: 'FILE_UPLOADED',
    targetTable: 'storage.objects',
    targetId: filePath,
    details: { bucket, fileName: file.name, size: file.size },
  });

  return NextResponse.json({ url: urlData.publicUrl, path: filePath });
}
