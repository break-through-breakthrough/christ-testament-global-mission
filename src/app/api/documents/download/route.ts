import { NextResponse } from 'next/server';
import { dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getSessionUserProfile, writeAuditLog } from '@/lib/auth-server';
import { sanitizeDownloadFilename } from '@/lib/cloudinary-url';
import { canViewDocument } from '@/lib/documents-server';
import type { CtgmDocumentItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = String(searchParams.get('id') || '').trim();
  const preview = searchParams.get('preview') === '1';
  if (!id) return NextResponse.json({ error: 'Document id is required.' }, { status: 400 });

  const doc = await dbQueryOne<CtgmDocumentItem & Record<string, unknown>>(
    `select * from public.ctgm_documents where id = $1 limit 1`,
    [id]
  );
  if (!doc) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

  const profile = await getSessionUserProfile();
  if (!canViewDocument(profile, doc.section, doc.visibility)) {
    return NextResponse.json(
      { error: 'You do not have permission to access this document.' },
      { status: profile ? 403 : 401 }
    );
  }

  const upstream = await fetch(doc.file_url);
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ error: 'Could not retrieve stored document.' }, { status: 502 });
  }

  const safeName = `${sanitizeDownloadFilename(doc.title, 'CTGM_Document')}.${doc.file_ext || 'pdf'}`;
  await writeAuditLog({
    actor: profile,
    action: preview ? 'DOCUMENT_PREVIEWED' : 'DOCUMENT_DOWNLOADED',
    targetTable: 'ctgm_documents',
    targetId: doc.id,
    details: { section: doc.section, fileName: doc.file_name },
  }).catch(() => {});

  return new NextResponse(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': doc.mime_type || upstream.headers.get('content-type') || 'application/octet-stream',
      'Content-Disposition': `${preview ? 'inline' : 'attachment'}; filename="${safeName}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
