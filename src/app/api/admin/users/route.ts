import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { requirePermission, writeAuditLog } from '@/lib/auth-server';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
  const auth = await requirePermission('users.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [users, rolePermissions, auditLogs] = await Promise.all([
    dbQuery(
      `select id, full_name, email, avatar_url, role, department, position_title,
              custom_permissions, notifications_enabled, is_active, created_at
       from public.user_profiles
       order by created_at desc`
    ),
    dbQuery(`select * from public.role_permissions`),
    dbQuery(`select * from public.audit_logs order by created_at desc limit 50`),
  ]);

  return NextResponse.json({ users, rolePermissions, auditLogs });
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
  const auth = await requirePermission('users.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const userId = String(body.userId || '');
  if (!userId) {
    return NextResponse.json({ error: 'userId is required.' }, { status: 400 });
  }

  if (body.role === 'super_administrator' && auth.profile.role !== 'super_administrator') {
    return NextResponse.json(
      { error: 'Only a Super Administrator can assign the Super Administrator role.' },
      { status: 403 }
    );
  }

  const sets: string[] = ['updated_at = now()'];
  const params: unknown[] = [];

  const pushSet = (col: string, val: unknown, isJson = false) => {
    params.push(isJson ? JSON.stringify(val) : val);
    sets.push(`${col} = $${params.length}${isJson ? '::jsonb' : ''}`);
  };

  if (body.role !== undefined) pushSet('role', body.role);
  if (body.department !== undefined) pushSet('department', body.department);
  if (body.position_title !== undefined) pushSet('position_title', body.position_title);
  if (body.custom_permissions !== undefined) pushSet('custom_permissions', body.custom_permissions, true);
  if (body.is_active !== undefined) pushSet('is_active', Boolean(body.is_active));

  params.push(userId);
  const updated = await dbQueryOne(
    `update public.user_profiles
     set ${sets.join(', ')}
     where id = $${params.length}
     returning id, full_name, email, avatar_url, role, department, position_title, custom_permissions, notifications_enabled, is_active, created_at`,
    params
  );

  if (!updated) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

  await writeAuditLog({
    actor: auth.profile,
    action: 'USER_ROLE_UPDATED',
    targetTable: 'user_profiles',
    targetId: userId,
    details: { role: body.role, custom_permissions: body.custom_permissions, is_active: body.is_active },
  });

  return NextResponse.json({ user: updated });
}
