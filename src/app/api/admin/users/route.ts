import { NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { requirePermission, writeAuditLog } from '@/lib/auth-server';

export async function GET() {
  const auth = await requirePermission('users.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminSupabase();
  const [{ data: users }, { data: rolePermissions }, { data: auditLogs }] = await Promise.all([
    admin.from('user_profiles').select('*').order('created_at', { ascending: false }),
    admin.from('role_permissions').select('*'),
    admin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
  ]);

  return NextResponse.json({
    users: users || [],
    rolePermissions: rolePermissions || [],
    auditLogs: auditLogs || [],
  });
}

export async function PATCH(request: Request) {
  const auth = await requirePermission('users.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const userId = String(body.userId || '');
  if (!userId) {
    return NextResponse.json({ error: 'userId is required.' }, { status: 400 });
  }

  // Only super_administrator can assign super_administrator
  if (body.role === 'super_administrator' && auth.profile.role !== 'super_administrator') {
    return NextResponse.json(
      { error: 'Only a Super Administrator can assign the Super Administrator role.' },
      { status: 403 }
    );
  }

  const updateFields: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (body.role !== undefined) updateFields.role = body.role;
  if (body.department !== undefined) updateFields.department = body.department;
  if (body.position_title !== undefined) updateFields.position_title = body.position_title;
  if (body.custom_permissions !== undefined) updateFields.custom_permissions = body.custom_permissions;
  if (body.is_active !== undefined) updateFields.is_active = Boolean(body.is_active);

  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from('user_profiles')
    .update(updateFields)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actor: auth.profile,
    action: 'USER_ROLE_UPDATED',
    targetTable: 'user_profiles',
    targetId: userId,
    details: updateFields,
  });

  return NextResponse.json({ user: data });
}
