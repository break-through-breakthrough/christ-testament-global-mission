import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, getSessionUserProfile, writeAuditLog } from '@/lib/auth-server';
import {
  CONFIDENTIAL_DOCUMENT_SECTIONS,
  canManageDocumentSection,
  canViewDocument,
  isValidDocumentSection,
} from '@/lib/documents-server';
import type { CtgmDocumentItem, MediaVisibilityStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ documents: [] });
  }

  const { searchParams } = new URL(request.url);
  const section = String(searchParams.get('section') || '').trim().toLowerCase();
  const recordId = searchParams.get('recordId')?.trim() || null;

  if (!isValidDocumentSection(section)) {
    return NextResponse.json({ error: 'Invalid document section.' }, { status: 400 });
  }

  const profile = await getSessionUserProfile();
  const canManage = canManageDocumentSection(profile, section);

  if (CONFIDENTIAL_DOCUMENT_SECTIONS.has(section) && !canManage) {
    return NextResponse.json(
      { error: 'Authorized section permission is required to view these confidential documents.' },
      { status: profile ? 403 : 401 }
    );
  }

  const rows = recordId
    ? await dbQuery<CtgmDocumentItem & Record<string, unknown>>(
        `select * from public.ctgm_documents where section = $1 and record_id = $2 order by created_at desc`,
        [section, recordId]
      )
    : await dbQuery<CtgmDocumentItem & Record<string, unknown>>(
        `select * from public.ctgm_documents where section = $1 order by created_at desc`,
        [section]
      );

  const visible = rows.filter((d) => canViewDocument(profile, section, d.visibility));
  return NextResponse.json({ documents: visible, canManage });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const section = String(body.section || '').trim().toLowerCase();
    if (!isValidDocumentSection(section)) {
      return NextResponse.json({ error: 'Invalid document section.' }, { status: 400 });
    }

    const profile = await getSessionUserProfile();
    if (!canManageDocumentSection(profile, section)) {
      return NextResponse.json(
        { error: 'You do not have permission to upload documents in this section.' },
        { status: profile ? 403 : 401 }
      );
    }

    const title = String(body.title || '').trim();
    const fileName = String(body.file_name || '').trim();
    const fileUrl = String(body.file_url || '').trim();
    if (!title || !fileName || !fileUrl) {
      return NextResponse.json({ error: 'Document title, file name, and file URL are required.' }, { status: 400 });
    }

    const rawVis = String(body.visibility || '') as MediaVisibilityStatus;
    const defaultVis: MediaVisibilityStatus = CONFIDENTIAL_DOCUMENT_SECTIONS.has(section)
      ? 'leaders_only'
      : 'published';
    const visibility: MediaVisibilityStatus =
      rawVis === 'published' || rawVis === 'members_only' || rawVis === 'leaders_only' || rawVis === 'unpublished'
        ? CONFIDENTIAL_DOCUMENT_SECTIONS.has(section) && rawVis === 'published'
          ? 'leaders_only'
          : rawVis
        : defaultVis;

    const ext = String(body.file_ext || fileName.split('.').pop() || 'pdf').toLowerCase().slice(0, 12);
    const actorUuid = getActorUuid(profile);

    const created = await dbQueryOne<CtgmDocumentItem & Record<string, unknown>>(
      `insert into public.ctgm_documents (
         section, record_id, title, description, reporting_period,
         file_name, file_ext, mime_type, file_bytes, file_url,
         cloudinary_public_id, resource_type, visibility, uploaded_by, uploader_name
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       returning *`,
      [
        section,
        body.record_id ? String(body.record_id) : null,
        title,
        body.description ? String(body.description).trim() : null,
        body.reporting_period ? String(body.reporting_period).trim() : null,
        fileName,
        ext,
        body.mime_type ? String(body.mime_type) : null,
        typeof body.file_bytes === 'number' ? body.file_bytes : null,
        fileUrl,
        body.cloudinary_public_id ? String(body.cloudinary_public_id) : null,
        body.resource_type === 'image' ? 'image' : 'raw',
        visibility,
        actorUuid,
        profile?.full_name || 'CTGM Leader',
      ]
    );

    await writeAuditLog({
      actor: profile,
      action: 'DOCUMENT_UPLOADED',
      targetTable: 'ctgm_documents',
      targetId: String(created?.id || ''),
      details: { section, title, fileName, visibility },
    });

    return NextResponse.json({ document: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to save document.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ error: 'Document id is required.' }, { status: 400 });

    const existing = await dbQueryOne<CtgmDocumentItem & Record<string, unknown>>(
      `select * from public.ctgm_documents where id = $1 limit 1`,
      [id]
    );
    if (!existing) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

    const profile = await getSessionUserProfile();
    if (!canManageDocumentSection(profile, existing.section)) {
      return NextResponse.json(
        { error: 'You do not have permission to modify documents in this section.' },
        { status: profile ? 403 : 401 }
      );
    }

    const nextVisibility =
      body.visibility &&
      ['published', 'members_only', 'leaders_only', 'unpublished'].includes(String(body.visibility))
        ? CONFIDENTIAL_DOCUMENT_SECTIONS.has(existing.section) && body.visibility === 'published'
          ? 'leaders_only'
          : String(body.visibility)
        : existing.visibility;

    const updated = await dbQueryOne<CtgmDocumentItem & Record<string, unknown>>(
      `update public.ctgm_documents
       set title = coalesce($1, title),
           description = $2,
           reporting_period = $3,
           visibility = $4,
           file_name = coalesce($5, file_name),
           file_ext = coalesce($6, file_ext),
           mime_type = coalesce($7, mime_type),
           file_bytes = coalesce($8, file_bytes),
           file_url = coalesce($9, file_url),
           cloudinary_public_id = coalesce($10, cloudinary_public_id),
           resource_type = coalesce($11, resource_type),
           updated_at = now()
       where id = $12
       returning *`,
      [
        body.title ? String(body.title).trim() : null,
        body.description !== undefined ? (body.description ? String(body.description).trim() : null) : existing.description,
        body.reporting_period !== undefined
          ? body.reporting_period
            ? String(body.reporting_period).trim()
            : null
          : existing.reporting_period,
        nextVisibility,
        body.file_name ? String(body.file_name) : null,
        body.file_ext ? String(body.file_ext) : null,
        body.mime_type ? String(body.mime_type) : null,
        typeof body.file_bytes === 'number' ? body.file_bytes : null,
        body.file_url ? String(body.file_url) : null,
        body.cloudinary_public_id ? String(body.cloudinary_public_id) : null,
        body.resource_type ? String(body.resource_type) : null,
        id,
      ]
    );

    await writeAuditLog({
      actor: profile,
      action: body.file_url ? 'DOCUMENT_REPLACED' : 'DOCUMENT_UPDATED',
      targetTable: 'ctgm_documents',
      targetId: id,
      details: { section: existing.section, title: updated?.title, visibility: nextVisibility },
    });

    return NextResponse.json({ document: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to update document.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = String(searchParams.get('id') || '').trim();
  if (!id) return NextResponse.json({ error: 'Document id is required.' }, { status: 400 });

  const existing = await dbQueryOne<CtgmDocumentItem & Record<string, unknown>>(
    `select * from public.ctgm_documents where id = $1 limit 1`,
    [id]
  );
  if (!existing) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

  const profile = await getSessionUserProfile();
  if (!canManageDocumentSection(profile, existing.section)) {
    return NextResponse.json(
      { error: 'You do not have permission to delete documents in this section.' },
      { status: profile ? 403 : 401 }
    );
  }

  await dbQuery(`delete from public.ctgm_documents where id = $1`, [id]);

  await writeAuditLog({
    actor: profile,
    action: 'DOCUMENT_DELETED',
    targetTable: 'ctgm_documents',
    targetId: id,
    details: { section: existing.section, title: existing.title, fileName: existing.file_name },
  });

  return NextResponse.json({ ok: true });
}
