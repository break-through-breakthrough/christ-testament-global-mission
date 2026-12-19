import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { ROLE_LABELS } from '@/lib/permissions';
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

  const [users, connectedAccounts, rolePermissions, auditLogs, recentLogins] = await Promise.all([
    dbQuery<{
      id: string;
      full_name: string;
      email: string;
      phone_number?: string | null;
      avatar_url: string | null;
      role: RoleName;
      department: string | null;
      position_title: string | null;
      custom_permissions: string[];
      notifications_enabled: boolean;
      is_active: boolean;
      account_status?: string;
      auth_provider?: string;
      last_login_at: string | null;
      login_count: number;
      previous_role: RoleName | null;
      previous_custom_permissions: string[] | null;
      role_temp_start_at: string | null;
      role_temp_expires_at: string | null;
      created_at: string;
    }>(
      `select id, full_name, email, phone_number, avatar_url, role, department, position_title,
              custom_permissions, notifications_enabled, is_active,
              coalesce(account_status, case when is_active then 'active' else 'disabled' end) as account_status,
              coalesce(auth_provider, 'email') as auth_provider,
              last_login_at, coalesce(login_count, 0) as login_count,
              previous_role, previous_custom_permissions, role_temp_start_at, role_temp_expires_at,
              created_at
       from public.user_profiles
       order by created_at desc`
    ),
    dbQuery<{ user_id: string; provider: string }>(
      `select user_id, provider from public.connected_accounts`
    ).catch(() => []),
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

  const providersByUser = new Map<string, string[]>();
  for (const row of connectedAccounts) {
    const arr = providersByUser.get(row.user_id) || [];
    if (!arr.includes(row.provider)) arr.push(row.provider);
    providersByUser.set(row.user_id, arr);
  }
  const enrichedUsers = users.map((u) => ({
    ...u,
    connected_providers: providersByUser.get(u.id) || [u.auth_provider || 'email'],
  }));

  const totalMembers = enrichedUsers.length;
  const loggedInMembers = enrichedUsers.filter((u) => Boolean(u.last_login_at)).length;
  const neverLoggedInMembers = totalMembers - loggedInMembers;
  const temporaryRoleCount = enrichedUsers.filter((u) => Boolean(u.role_temp_expires_at)).length;

  return NextResponse.json({
    users: enrichedUsers,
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
  const actionType = String(body.action || 'update');

  // Bulk restoration: reactivate suspended/disabled accounts, restore deleted logins from audit_logs,
  // and re-sync any registered accounts present in neon_auth.user.
  if (actionType === 'restore_all_members') {
    if (auth.profile.role !== 'super_administrator') {
      return NextResponse.json(
        { error: 'Only the Super Administrator may restore all registered member accounts.' },
        { status: 403 }
      );
    }

    const reactivatedRows = await dbQuery<{ id: string }>(
      `update public.user_profiles
       set is_active = true,
           account_status = 'active',
           updated_at = now()
       where (is_active = false or account_status in ('suspended', 'disabled'))
         and coalesce(account_status, 'active') <> 'deleted'
         and email not like 'deleted+%@deleted.ctgm.local'
       returning id`
    );

    const deletedLogs = await dbQuery<{
      target_id: string | null;
      details: { deletedOriginalEmail?: string; fullName?: string; previousRole?: string } | null;
    }>(
      `select distinct on (target_id) target_id, details
       from public.audit_logs
       where action = 'LOGIN_ACCOUNT_PERMANENTLY_DELETED'
         and target_id is not null
       order by target_id, created_at desc`
    ).catch(() => []);

    let restoredDeletedCount = 0;
    for (const row of deletedLogs) {
      const targetId = row.target_id;
      const origEmail = row.details?.deletedOriginalEmail?.trim().toLowerCase();
      if (!targetId || !origEmail) continue;
      const conflict = await dbQueryOne<{ id: string }>(
        `select id from public.user_profiles where lower(trim(email)) = $1 and id <> $2 limit 1`,
        [origEmail, targetId]
      );
      if (conflict) continue;
      const prevRole = row.details?.previousRole || 'viewer';
      const restored = await dbQueryOne<{ id: string }>(
        `update public.user_profiles
         set email = $1,
             is_active = true,
             account_status = 'active',
             role = $2,
             updated_at = now()
         where id = $3
           and (account_status = 'deleted' or email like 'deleted+%@deleted.ctgm.local')
         returning id`,
        [origEmail, prevRole, targetId]
      ).catch(() => null);
      if (restored) restoredDeletedCount++;
    }

    let syncedFromNeonAuth = 0;
    try {
      const neonRows = await dbQuery<{
        id: string;
        email: string;
        name: string | null;
      }>(
        `select id::text as id, lower(trim(email)) as email, name
         from neon_auth."user"
         where email is not null and btrim(email) <> ''`
      );
      for (const nr of neonRows) {
        const existing = await dbQueryOne<{ id: string }>(
          `select id from public.user_profiles where lower(trim(email)) = $1 limit 1`,
          [nr.email]
        );
        if (!existing) {
          const inserted = await dbQueryOne<{ id: string }>(
            `insert into public.user_profiles (full_name, email, role, position_title, neon_auth_user_id, is_active, account_status)
             values ($1, $2, 'viewer', 'Registered Member', $3, true, 'active')
             on conflict do nothing
             returning id`,
            [nr.name || nr.email.split('@')[0], nr.email, nr.id]
          ).catch(() => null);
          if (inserted) syncedFromNeonAuth++;
        }
      }
    } catch {
      // neon_auth schema not accessible or not initialized in this database
    }

    await writeAuditLog({
      actor: auth.profile,
      action: 'ALL_MEMBERS_RESTORED',
      targetTable: 'user_profiles',
      details: {
        reactivatedCount: reactivatedRows.length,
        restoredDeletedCount,
        syncedFromNeonAuth,
      },
    });

    return NextResponse.json({
      ok: true,
      reactivatedCount: reactivatedRows.length,
      restoredDeletedCount,
      syncedFromNeonAuth,
      message: `Restoration complete: ${reactivatedRows.length} suspended/disabled reactivated, ${restoredDeletedCount} deleted profile(s) restored, ${syncedFromNeonAuth} Neon Auth account(s) synced.`,
    });
  }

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
  }>(
    `select id, full_name, email, role, custom_permissions, previous_role, previous_custom_permissions, role_temp_expires_at, is_active
     from public.user_profiles where id = $1`,
    [userId]
  );

  if (!target) {
    return NextResponse.json({ error: 'Member profile not found.' }, { status: 404 });
  }

  // Protect Super Administrator and prevent self-lockout
  if (target.role === 'super_administrator' && auth.profile.role !== 'super_administrator') {
    return NextResponse.json(
      { error: 'Primary Super Administrator accounts cannot be modified by another account.' },
      { status: 403 }
    );
  }
  if (userId === auth.profile.id && (body.is_active === false || (body.role && body.role !== target.role))) {
    return NextResponse.json(
      { error: 'For safety, you cannot demote or deactivate your own signed-in manager account.' },
      { status: 400 }
    );
  }
  if (body.role === 'super_administrator' && auth.profile.role !== 'super_administrator') {
    return NextResponse.json(
      { error: 'Only a Super Administrator can assign the Super Administrator role.' },
      { status: 403 }
    );
  }

  const actorUuid = getActorUuid(auth.profile);

  if (actionType === 'reset_login_access') {
    if (auth.profile.role !== 'super_administrator') {
      return NextResponse.json(
        { error: 'Only the Super Administrator may reset a user login identity.' },
        { status: 403 }
      );
    }
    await dbQuery(`delete from public.connected_accounts where user_id = $1`, [userId]).catch(() => {});
    await dbQuery(`update public.password_reset_tokens set used_at = now() where user_id = $1 and used_at is null`, [userId]).catch(() => {});
    const updated = await dbQueryOne(
      `update public.user_profiles
       set password_hash = null,
           session_version = coalesce(session_version, 1) + 1,
           account_status = 'active',
           is_active = true,
           updated_at = now()
       where id = $1
       returning id, full_name, email, role, is_active, account_status`,
      [userId]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: 'USER_LOGIN_ACCESS_RESET',
      targetTable: 'user_profiles',
      targetId: userId,
      details: { email: target.email, ministryRecordsPreserved: true },
    });
    return NextResponse.json({
      ok: true,
      user: updated,
      message: 'Login access reset cleanly. Existing ministry records are preserved, and the member can now register fresh credentials.',
    });
  }

  if (actionType === 'suspend' || actionType === 'reactivate') {
    const nextActive = actionType === 'reactivate';
    const nextStatus = nextActive ? 'active' : 'suspended';
    const updated = await dbQueryOne(
      `update public.user_profiles
       set is_active = $1,
           account_status = $2,
           session_version = coalesce(session_version, 1) + 1,
           updated_at = now()
       where id = $3
       returning id, full_name, email, role, is_active, account_status`,
      [nextActive, nextStatus, userId]
    );
    await writeAuditLog({
      actor: auth.profile,
      action: nextActive ? 'USER_ACCOUNT_REACTIVATED' : 'USER_ACCOUNT_SUSPENDED',
      targetTable: 'user_profiles',
      targetId: userId,
      details: { email: target.email, nextStatus },
    });
    return NextResponse.json({ ok: true, user: updated });
  }

  if (actionType === 'restore_role' || actionType === 'revoke_temp' || actionType === 'revoke_all') {
    const restoreRole: RoleName = actionType === 'revoke_all' ? 'viewer' : target.previous_role || 'viewer';
    const restorePerms =
      actionType === 'revoke_all'
        ? []
        : Array.isArray(target.previous_custom_permissions)
        ? target.previous_custom_permissions
        : [];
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
      action: actionType === 'revoke_all' ? 'USER_ACCESS_REVOKED_TO_MEMBER' : 'USER_ROLE_RESTORED',
      targetTable: 'user_profiles',
      targetId: userId,
      details: { previousRole: target.role, restoredRole: restoreRole },
    });

    await sendMinistryNotification({
      title: 'Role & Access Update',
      body:
        actionType === 'revoke_all'
          ? 'Your leadership section access was ended and your account returned to Ordinary Member access.'
          : `Your temporary leadership assignment ended. Your account has been restored to ${ROLE_LABELS[restoreRole] || restoreRole}.`,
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
    if (body.role === 'super_administrator') {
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
      ? body.custom_permissions.map((p: unknown) => String(p)).filter(Boolean)
      : target.custom_permissions || [];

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

// DELETE: Permanently delete a user's LOGIN IDENTITY while preserving all ministry records
export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
  const auth = await requirePermission('users.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (auth.profile.role !== 'super_administrator') {
    return NextResponse.json(
      { error: 'Only the Super Administrator may permanently delete login accounts.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const userId = String(searchParams.get('userId') || '').trim();
  const modeRaw = String(searchParams.get('mode') || 'login_only').trim().toLowerCase();
  const mode: 'login_only' | 'remove_membership' =
    modeRaw === 'remove_membership' ? 'remove_membership' : 'login_only';
  if (!userId) {
    return NextResponse.json({ error: 'userId is required.' }, { status: 400 });
  }

  if (userId === auth.profile.id) {
    return NextResponse.json(
      { error: 'You cannot delete your own Super Administrator login account.' },
      { status: 400 }
    );
  }

  const target = await dbQueryOne<{
    id: string;
    email: string;
    full_name: string;
    role: RoleName;
    neon_auth_user_id: string | null;
  }>(
    `select id, email, full_name, role, neon_auth_user_id
     from public.user_profiles
     where id = $1
     limit 1`,
    [userId]
  );

  if (!target) {
    return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
  }

  if (target.role === 'super_administrator') {
    const countRow = await dbQueryOne<{ cnt: string }>(
      `select count(*)::text as cnt from public.user_profiles where role = 'super_administrator' and is_active = true`
    );
    if (Number(countRow?.cnt || 0) <= 1) {
      return NextResponse.json(
        { error: 'Cannot delete the last remaining Super Administrator account.' },
        { status: 400 }
      );
    }
  }

  // 1. Delete the user's authentication identity in Neon Auth when configured
  const neonBase = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, '');
  let neonAuthDeleted = false;
  if (neonBase && target.neon_auth_user_id) {
    try {
      const naRes = await fetch(`${neonBase}/admin/remove-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: target.neon_auth_user_id }),
      });
      neonAuthDeleted = naRes.ok;
    } catch {
      // continue revoking local auth identity
    }
  }

  // 2. Remove linked OAuth connections and invalidate pending recovery tokens
  await dbQuery(`delete from public.connected_accounts where user_id = $1`, [userId]).catch(() => {});
  await dbQuery(`delete from public.password_reset_tokens where user_id = $1`, [userId]).catch(() => {});

  if (mode === 'remove_membership') {
    // Deactivate CTGM membership while preserving historical ministry, finance, attendance & baptism records
    await dbQuery(
      `update public.user_profiles
       set password_hash = null,
           neon_auth_user_id = null,
           is_active = false,
           account_status = 'removed',
           role = 'viewer',
           custom_permissions = '[]'::jsonb,
           previous_role = null,
           previous_custom_permissions = null,
           role_temp_start_at = null,
           role_temp_expires_at = null,
           session_version = coalesce(session_version, 1) + 1,
           updated_at = now()
       where id = $1`,
      [userId]
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'MEMBER_REMOVED_FROM_MEMBERSHIP',
      targetTable: 'user_profiles',
      targetId: userId,
      details: {
        memberEmail: target.email,
        fullName: target.full_name,
        previousRole: target.role,
        mode,
        neonAuthDeleted,
        historicalRecordsPreserved: true,
      },
    });

    return NextResponse.json({
      ok: true,
      mode,
      message: `${target.full_name} (${target.email}) has been removed from active CTGM membership and all login sessions were revoked. Historical ministry records were preserved.`,
    });
  }

  // mode === 'login_only': Delete Email/Login Account so the person can register afresh
  const archivedEmail = `deleted+${userId}@deleted.ctgm.local`;
  await dbQuery(
    `update public.user_profiles
     set email = $1,
         password_hash = null,
         neon_auth_user_id = null,
         is_active = false,
         account_status = 'deleted',
         role = 'viewer',
         custom_permissions = '[]'::jsonb,
         previous_role = null,
         previous_custom_permissions = null,
         role_temp_start_at = null,
         role_temp_expires_at = null,
         session_version = coalesce(session_version, 1) + 1,
         updated_at = now()
     where id = $2`,
    [archivedEmail, userId]
  );

  await writeAuditLog({
    actor: auth.profile,
    action: 'LOGIN_ACCOUNT_PERMANENTLY_DELETED',
    targetTable: 'user_profiles',
    targetId: userId,
    details: {
      deletedOriginalEmail: target.email,
      fullName: target.full_name,
      previousRole: target.role,
      mode,
      neonAuthDeleted,
      ministryRecordsPreserved: true,
      canRegisterFresh: true,
    },
  });

  return NextResponse.json({
    ok: true,
    mode,
    message: `Email/login account for ${target.email} deleted and all sessions revoked. Previous privileges were cleared, ministry records were preserved, and this email may now register a fresh account.`,
  });
}
