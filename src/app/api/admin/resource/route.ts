import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { requirePermission, writeAuditLog } from '@/lib/auth-server';

const RESOURCE_PERMISSIONS: Record<string, string> = {
  organization_settings: 'org.manage',
  scriptures: 'scriptures.manage',
  events: 'events.manage',
  leaders: 'leaders.manage',
  departments: 'departments.manage',
  praise_worship_members: 'praise_worship.manage',
  praise_worship_songs: 'praise_worship.manage',
  projects: 'projects.manage',
  sermons: 'sermons.manage',
  media_gallery: 'media.manage',
  updates: 'updates.manage',
  ministry_impact: 'impact.manage',
  prayer_requests: 'prayers.view',
  comments: 'comments.moderate',
};

export async function POST(request: Request) {
  const body = await request.json();
  const table = String(body.table || '');
  const payload = body.payload || {};

  const perm = RESOURCE_PERMISSIONS[table];
  if (!perm) return NextResponse.json({ error: 'Unsupported resource.' }, { status: 400 });

  const auth = await requirePermission(perm);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminSupabase();
  const insertData =
    table === 'events' || table === 'scriptures'
      ? { ...payload, created_by: auth.profile.id }
      : payload;

  const { data, error } = await admin.from(table).insert(insertData).select('*').single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actor: auth.profile,
    action: `${table.toUpperCase()}_CREATED`,
    targetTable: table,
    targetId: String(data.id),
  });

  return NextResponse.json({ item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const body = await request.json();
  const table = String(body.table || '');
  const id = body.id;
  const payload = body.payload || {};

  let perm = RESOURCE_PERMISSIONS[table];
  if (table === 'organization_settings' && payload.theme_config && Object.keys(payload).length === 1) {
    perm = 'theme.manage';
  }
  if (table === 'organization_settings' && payload.mpesa_config && Object.keys(payload).length === 1) {
    perm = 'mpesa.manage';
  }
  if (!perm) return NextResponse.json({ error: 'Unsupported resource.' }, { status: 400 });

  const auth = await requirePermission(perm);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminSupabase();
  const targetId = table === 'organization_settings' ? 1 : id;
  if (!targetId) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });

  const updateBody =
    table === 'organization_settings'
      ? { ...payload, updated_at: new Date().toISOString() }
      : payload;

  const { data, error } = await admin
    .from(table)
    .update(updateBody)
    .eq('id', targetId)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actor: auth.profile,
    action: `${table.toUpperCase()}_UPDATED`,
    targetTable: table,
    targetId: String(targetId),
  });

  return NextResponse.json({ item: data });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const table = String(searchParams.get('table') || '');
  const id = searchParams.get('id');

  const perm = RESOURCE_PERMISSIONS[table];
  if (!perm || table === 'organization_settings') {
    return NextResponse.json({ error: 'Cannot delete this resource.' }, { status: 400 });
  }
  if (!id) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });

  const auth = await requirePermission(perm);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminSupabase();
  const { error } = await admin.from(table).delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actor: auth.profile,
    action: `${table.toUpperCase()}_DELETED`,
    targetTable: table,
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
