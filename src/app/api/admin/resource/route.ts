import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { canRectifyExisting } from '@/lib/permissions';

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

// POST: Authorized leaders can key in NEW information
export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured in Environment Variables (NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY).' },
      { status: 503 }
    );
  }

  const body = await request.json();
  const table = String(body.table || '');
  const payload = body.payload || {};

  const perm = RESOURCE_PERMISSIONS[table];
  if (!perm) return NextResponse.json({ error: 'Unsupported resource.' }, { status: 400 });

  const auth = await requirePermission(perm);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminSupabase();
  const actorUuid = getActorUuid(auth.profile);
  const insertData =
    table === 'events' || table === 'scriptures'
      ? { ...payload, created_by: actorUuid }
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

// PATCH: Only the Manager or a leader with 'records.rectify' permission can edit existing records
export async function PATCH(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured in Environment Variables (NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY).' },
      { status: 503 }
    );
  }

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

  if (!canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      {
        error:
          'Only the Manager or a permitted leader can edit existing records. You may key in new information.',
      },
      { status: 403 }
    );
  }

  const admin = createAdminSupabase();
  const targetId = table === 'organization_settings' ? 1 : id;
  if (!targetId) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });

  const updateBody =
    table === 'organization_settings'
      ? { ...payload, updated_at: new Date().toISOString() }
      : payload;

  const query =
    table === 'organization_settings'
      ? admin.from(table).upsert({ id: 1, ...updateBody }).select('*').single()
      : admin.from(table).update(updateBody).eq('id', targetId).select('*').single();

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actor: auth.profile,
    action: `${table.toUpperCase()}_UPDATED`,
    targetTable: table,
    targetId: String(targetId),
  });

  return NextResponse.json({ item: data });
}

// DELETE: Only the Manager or a leader with 'records.rectify' permission can delete existing records
export async function DELETE(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
  }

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

  if (!canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      {
        error:
          'Only the Manager or a permitted leader can delete existing records. You may key in new information.',
      },
      { status: 403 }
    );
  }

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
