import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import {
  DESIGNATED_SUPER_ADMIN_EMAIL,
  RESTRICTED_TEMPORARY_PERMISSIONS,
  ROLE_LABELS,
  isAdminRole,
  isManagerRole,
  isSuperAdminAccount,
  isSuperAdminRole,
} from '@/lib/permissions';
import { sendMinistryNotification } from '@/lib/push';
import type { RoleName } from '@/lib/types';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
  const auth = await requirePermission('users.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  // Auto-restore any expired temporary roles before listing
  await dbQuery(
    `update public.user_profiles
     set role = coalesce(previous_role, 'viewer'),
         custom_permissions = coalesce(previous_custom_permissions, '[]'::jsonb),
         previous_role = null,
         previous_custom_permissions = null,
         role_temp_start_at = null,
         role_temp_expires_at = null,
         updated_at = now()
     where role_temp_expires_at is not null
       and role_temp_expires_at <= now()`
  );

  const [users, rolePermissions, auditLogs, recentLogins] = await Promise.all([
    dbQuery<{
      id: string;
      full_name: string;
      email: string;
      avatar_url: string | null;
      role: RoleName;
      department: string | null;
      position_title: string | null;
      custom_permissions: string[];
      notifications_enabled: boolean;
      is_active: boolean;
      last_login_at: string | null;
      login_count: number;
      previous_role: RoleName | null;
      previous_custom_permissions: string[] | null;
      role_temp_start_at: string | null;
      role_temp_expires_at: string | null;
      neon_auth_user_id: string | null;
      email_verified: boolean;
      is_protected: boolean;
      created_at: string;
    }>(
      `select id, full_name, email, avatar_url, role, department, position_title,
              custom_permissions, notifications_enabled, is_active,
              last_login_at, coalesce(login_count, 0) as login_count,
              previous_role, previous_custom_permissions, role_temp_start_at, role_temp_expires_at,
              neon_auth_user_id, coalesce(email_verified, false) as email_verified,
              coalesce(is_protected, false) as is_protected,
              created_at
       from public.user_profiles
       order by created_at desc`
    ),
    dbQuery(`select * from public.role_permissions`),
    dbQuery(`select * from public.audit_logs order by created_at desc limit 60`),
    dbQuery(
      `select id, full_name, email, role, last_login_at, coalesce(login_count, 0) as login_count
       from public.user_profiles
       where last_login_at is not null
       order by last_login_at desc
       limit 20`
    ),
  ]);

  const totalMembers = users.length;
  const loggedInMembers = users.filter((u) => Boolean(u.last_login_at)).length;
  const neverLoggedInMembers = totalMembers - loggedInMembers;
  const temporaryRoleCount = users.filter((u) => Boolean(u.role_temp_expires_at)).length;

  return NextResponse.json({
    users,
    rolePermissions,
    auditLogs,
    recentLogins,
    stats: {
      totalMembers,
      loggedInMembers,
      neverLoggedInMembers,
      temporaryRoleCount,
    },
  });
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
  const auth = await requirePermission('users.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const userId = String(body.userId || '').trim();
  if (!userId) {
    return NextResponse.json({ error: 'userId is required.' }, { status: 400 });
  }

  const target = await dbQueryOne<{
    id: string;
    full_name: string;
    email: string;
    role: RoleName;
    custom_permissions: string[] | null;
    previous_role: RoleName | null;
    previous_custom_permissions: string[] | null;
    role_temp_expires_at: string | null;
    is_active: boolean;
    is_protected: boolean;
  }>(
    `select id, full_name, email, role, custom_permissions, previous_role, previous_custom_permissions,
            role_temp_expires_at, is_active, coalesce(is_protected, false) as is_protected
     from public.user_profiles where id = $1`,
    [userId]
  );

  if (!target) {
    return NextResponse.json({ error: 'Member profile not found.' }, { status: 404 });
  }

  const actorIsSuperAdmin = isSuperAdminAccount(auth.profile);
  const actorIsManagerOnly = isManagerRole(auth.profile.role) || auth.profile.id === 'manager-quick-pin';
  const targetIsDesignatedOwner = target.email.trim().toLowerCase() === DESIGNATED_SUPER_ADMIN_EMAIL;
  const targetIsSuperAdmin = isSuperAdminRole(target.role) || targetIsDesignatedOwner || target.is_protected;

  // 1. Absolute protection for the permanent designated Super Administrator account
  if (targetIsDesignatedOwner) {
    return NextResponse.json(
      { error: 'The designated permanent Super Administrator account cannot be demoted, suspended, or modified.' },
      { status: 403 }
    );
  }

  // 2. Non-Super Admins (Administrators, Managers, Quick PIN) may never modify any Super Administrator
  if (targetIsSuperAdmin && !actorIsSuperAdmin) {
    return NextResponse.json(
      { error: 'Administrators and Managers cannot modify, suspend, or demote a Super Administrator account.' },
      { status: 403 }
    );
  }

  // 3. Self-lockout guard
  if (userId === auth.profile.id && (body.is_active === false || (body.role && body.role !== target.role))) {
    return NextResponse.json(
      { error: 'For safety, you cannot demote or deactivate your own signed-in account.' },
      { status: 400 }
    );
  }

  // 4. Only a verified Super Administrator may appoint or remove super_admin, administrator, or permanent manager
  if (body.role !== undefined) {
    if (isSuperAdminRole(body.role)) {
      if (!actorIsSuperAdmin) {
        return NextResponse.json(
          { error: 'Only an active Super Administrator may appoint another Super Administrator.' },
          { status: 403 }
        );
      }
      if (body.confirmSuperAdminAppointment !== true) {
        return NextResponse.json(
          { error: 'Appointing a Super Administrator requires explicit confirmation.' },
          { status: 400 }
        );
      }
    }

    if ((body.role === 'administrator' || body.role === 'manager') && !actorIsSuperAdmin) {
      return NextResponse.json(
        { error: 'Only the Super Administrator may appoint Administrators or Managers.' },
        { status: 403 }
      );
    }
  }

  // 5. Managers cannot modify existing Administrators or appoint permanent high-privilege roles
  if (actorIsManagerOnly) {
    if (isAdminRole(target.role) || target.role === 'manager') {
      return NextResponse.json(
        { error: 'Managers cannot modify Administrators, Managers, or Super Administrators.' },
        { status: 403 }
      );
    }
    if (body.role !== undefined && body.isTemporary !== true && body.action !== 'restore_role' && body.action !== 'revoke_temp') {
      if (body.role !== 'viewer') {
        return NextResponse.json(
          { error: 'Managers may only assign approved temporary leadership roles or restore members to Viewer.' },
          { status: 403 }
        );
      }
    }
  }

  const actorUuid = getActorUuid(auth.profile);
  const actionType = String(body.action || 'update');

  if (actionType === 'restore_role' || actionType === 'revoke_temp') {
    const restoreRole: RoleName = target.previous_role || 'viewer';
    const restorePerms = Array.isArray(target.previous_custom_permissions) ? target.previous_custom_permissions : [];
    const updated = await dbQueryOne(
      `update public.user_profiles
       set role = $1,
           custom_permissions = $2::jsonb,
           previous_role = null,
           previous_custom_permissions = null,
           role_temp_start_at = null,
           role_temp_expires_at = null,
           updated_at = now()
       where id = $3
       returning id, full_name, email, avatar_url, role, department, position_title,
                 custom_permissions, notifications_enabled, is_active,
                 last_login_at, coalesce(login_count, 0) as login_count,
                 previous_role, previous_custom_permissions, role_temp_start_at, role_temp_expires_at, created_at`,
      [restoreRole, JSON.stringify(restorePerms), userId]
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'USER_ROLE_RESTORED',
      targetTable: 'user_profiles',
      targetId: userId,
      details: { previousTemporaryRole: target.role, restoredRole: restoreRole },
    });

    await sendMinistryNotification({
      title: 'Role & Access Update',
      body: `Your temporary leadership assignment ended. Your account has been restored to ${ROLE_LABELS[restoreRole] || restoreRole}.`,
      category: 'role_change',
      targetUrl: '/profile',
      audience: 'individual',
      recipientUserId: userId,
      senderId: actorUuid,
      senderName: auth.profile.full_name,
    }).catch(() => undefined);

    return NextResponse.json({ user: updated });
  }

  const sets: string[] = ['updated_at = now()'];
  const params: unknown[] = [];
  const pushSet = (col: string, val: unknown, isJson = false) => {
    params.push(isJson ? JSON.stringify(val) : val);
    sets.push(`${col} = $${params.length}${isJson ? '::jsonb' : ''}`);
  };

  const isTemporary = body.isTemporary === true;
  if (isTemporary) {
    if (isSuperAdminRole(body.role)) {
      return NextResponse.json(
        { error: 'Super Administrator cannot be assigned temporarily.' },
        { status: 400 }
      );
    }
    const expMs = body.tempExpiresAt ? new Date(String(body.tempExpiresAt)).getTime() : NaN;
    if (!Number.isFinite(expMs) || expMs <= Date.now()) {
      return NextResponse.json(
        { error: 'Please specify a valid future expiry date & time for the temporary assignment.' },
        { status: 400 }
      );
    }
    const startIso = body.tempStartAt
      ? new Date(String(body.tempStartAt)).toISOString()
      : new Date().toISOString();

    const originalRole = target.previous_role || target.role;
    const originalCustom = target.previous_custom_permissions || target.custom_permissions || [];
    const safeCustom = Array.isArray(body.custom_permissions)
      ? body.custom_permissions.filter((p: string) => !RESTRICTED_TEMPORARY_PERMISSIONS.has(String(p)))
      : (target.custom_permissions || []).filter((p) => !RESTRICTED_TEMPORARY_PERMISSIONS.has(p));

    pushSet('previous_role', originalRole);
    pushSet('previous_custom_permissions', originalCustom, true);
    pushSet('role_temp_start_at', startIso);
    pushSet('role_temp_expires_at', new Date(expMs).toISOString());
    if (body.role !== undefined) pushSet('role', body.role);
    pushSet('custom_permissions', safeCustom, true);
  } else {
    if (body.isTemporary === false) {
      sets.push('previous_role = null');
      sets.push('previous_custom_permissions = null');
      sets.push('role_temp_start_at = null');
      sets.push('role_temp_expires_at = null');
    }
    if (body.role !== undefined) pushSet('role', body.role);
    if (body.custom_permissions !== undefined) pushSet('custom_permissions', body.custom_permissions, true);
  }

  if (body.department !== undefined) pushSet('department', body.department);
  if (body.position_title !== undefined) pushSet('position_title', body.position_title);
  if (body.is_active !== undefined) pushSet('is_active', Boolean(body.is_active));

  params.push(userId);
  const updated = await dbQueryOne<{
    id: string;
    role: RoleName;
    role_temp_expires_at: string | null;
  } & Record<string, unknown>>(
    `update public.user_profiles
     set ${sets.join(', ')}
     where id = $${params.length}
     returning id, full_name, email, avatar_url, role, department, position_title,
               custom_permissions, notifications_enabled, is_active,
               last_login_at, coalesce(login_count, 0) as login_count,
               previous_role, previous_custom_permissions, role_temp_start_at, role_temp_expires_at, created_at`,
    params
  );

  if (!updated) return NextResponse.json({ error: 'User not found.' }, { status: 404 });

  await writeAuditLog({
    actor: auth.profile,
    action: isTemporary ? 'TEMPORARY_ROLE_ASSIGNED' : 'USER_ROLE_UPDATED',
    targetTable: 'user_profiles',
    targetId: userId,
    details: {
      previousRole: target.role,
      newRole: updated.role,
      isTemporary,
      tempExpiresAt: updated.role_temp_expires_at,
      custom_permissions: body.custom_permissions,
      is_active: body.is_active,
    },
  });

  if (body.role !== undefined || body.custom_permissions !== undefined || isTemporary) {
    const label = ROLE_LABELS[updated.role] || updated.role;
    const expiryNote = updated.role_temp_expires_at
      ? ` (temporary assignment active until ${new Date(updated.role_temp_expires_at).toLocaleString()})`
      : '';
    await sendMinistryNotification({
      title: 'Role & Permission Update',
      body: `Leadership updated your CTGM portal role to ${label}${expiryNote}.`,
      category: 'role_change',
      targetUrl: isTemporary || updated.role !== 'viewer' ? '/studio' : '/profile',
      audience: 'individual',
      recipientUserId: userId,
      senderId: actorUuid,
      senderName: auth.profile.full_name,
    }).catch(() => undefined);
  }

  return NextResponse.json({ user: updated });
}
