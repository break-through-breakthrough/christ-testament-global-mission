import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requireSuperAdmin, writeAuditLog } from '@/lib/auth-server';
import { DESIGNATED_SUPER_ADMIN_EMAIL, ROLE_LABELS, isSuperAdminRole } from '@/lib/permissions';
import { findNeonAuthUserByEmail, getNeonAuthBaseUrl, reconcileDesignatedSuperAdmin } from '@/lib/neon-auth';
import { isCloudinaryConfigured } from '@/lib/cloudinary';
import { sendMinistryNotification } from '@/lib/push';
import type { RoleName } from '@/lib/types';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requireSuperAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const [
    usersSummary,
    staffRoster,
    recentLogins,
    auditLogs,
    securityRow,
    designatedProfile,
    designatedNeon,
  ] = await Promise.all([
    dbQueryOne<{
      total_members: string;
      logged_in_members: string;
      temp_roles: string;
      admins_count: string;
      managers_count: string;
    }>(
      `select
         count(*)::text as total_members,
         count(*) filter (where last_login_at is not null)::text as logged_in_members,
         count(*) filter (where role_temp_expires_at is not null)::text as temp_roles,
         count(*) filter (where role in ('super_admin','super_administrator','administrator'))::text as admins_count,
         count(*) filter (where role = 'manager')::text as managers_count
       from public.user_profiles`
    ),
    dbQuery(
      `select id, full_name, email, role, department, is_active,
              coalesce(is_protected, false) as is_protected,
              coalesce(email_verified, false) as email_verified,
              neon_auth_user_id, last_login_at, coalesce(login_count, 0) as login_count, created_at
       from public.user_profiles
       where role in ('super_admin','super_administrator','administrator','manager')
          or lower(trim(email)) = $1
       order by
         case
           when lower(trim(email)) = $1 then 0
           when role in ('super_admin','super_administrator') then 1
           when role = 'administrator' then 2
           else 3
         end,
         created_at asc`,
      [DESIGNATED_SUPER_ADMIN_EMAIL]
    ),
    dbQuery(
      `select id, full_name, email, role, last_login_at, coalesce(login_count, 0) as login_count
       from public.user_profiles
       where last_login_at is not null
       order by last_login_at desc
       limit 20`
    ),
    dbQuery(`select * from public.audit_logs order by created_at desc limit 80`),
    dbQueryOne<{ updated_at: string | null; vapid_public_key: string | null }>(
      `select updated_at, vapid_public_key from public.security_settings where id = 1`
    ),
    dbQueryOne<{
      id: string;
      email: string;
      role: string;
      email_verified: boolean;
      neon_auth_user_id: string | null;
      is_protected: boolean;
    }>(
      `select id, email, role, coalesce(email_verified, false) as email_verified,
              neon_auth_user_id, coalesce(is_protected, false) as is_protected
       from public.user_profiles
       where lower(trim(email)) = $1
       limit 1`,
      [DESIGNATED_SUPER_ADMIN_EMAIL]
    ),
    findNeonAuthUserByEmail(DESIGNATED_SUPER_ADMIN_EMAIL),
  ]);

  const totalMembers = Number(usersSummary?.total_members || 0);
  const loggedInMembers = Number(usersSummary?.logged_in_members || 0);

  return NextResponse.json({
    superAdmin: auth.profile,
    designatedAccount: {
      email: DESIGNATED_SUPER_ADMIN_EMAIL,
      registered: Boolean(designatedProfile),
      role: designatedProfile?.role || null,
      emailVerified: Boolean(designatedProfile?.email_verified || designatedNeon?.emailVerified),
      neonAuthId: designatedProfile?.neon_auth_user_id || designatedNeon?.id || null,
      isProtected: Boolean(designatedProfile?.is_protected),
    },
    stats: {
      totalMembers,
      loggedInMembers,
      neverLoggedInMembers: totalMembers - loggedInMembers,
      temporaryRoleCount: Number(usersSummary?.temp_roles || 0),
      adminsCount: Number(usersSummary?.admins_count || 0),
      managersCount: Number(usersSummary?.managers_count || 0),
    },
    staffRoster,
    recentLogins,
    auditLogs,
    integrations: {
      neonDatabase: isDatabaseConfigured(),
      neonAuth: Boolean(getNeonAuthBaseUrl()) || Boolean(designatedNeon),
      cloudinary: isCloudinaryConfigured(),
      webPushVapid: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || securityRow?.vapid_public_key),
      mpesaDaraja: Boolean(process.env.MPESA_CONSUMER_KEY && process.env.MPESA_PASSKEY),
      lastSecurityUpdate: securityRow?.updated_at || null,
    },
  });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requireSuperAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const action = String(body.action || '');
  const actorUuid = getActorUuid(auth.profile);

  if (action === 'sync_designated_mapping') {
    const profile = await dbQueryOne<{ id: string; email_verified: boolean; neon_auth_user_id: string | null }>(
      `select id, coalesce(email_verified, false) as email_verified, neon_auth_user_id
       from public.user_profiles
       where lower(trim(email)) = $1
       limit 1`,
      [DESIGNATED_SUPER_ADMIN_EMAIL]
    );
    const neonRec = await findNeonAuthUserByEmail(DESIGNATED_SUPER_ADMIN_EMAIL);

    if (!profile) {
      return NextResponse.json(
        {
          error:
            'christtestamentglobalmission@gmail.com has not registered yet. Register and verify the account cleanly via Neon Auth first.',
        },
        { status: 404 }
      );
    }

    const verified = Boolean(profile.email_verified || neonRec?.emailVerified);
    if (!verified) {
      return NextResponse.json(
        { error: 'Account exists, but email verification in Neon Auth is still pending.' },
        { status: 400 }
      );
    }

    await reconcileDesignatedSuperAdmin({
      userId: profile.id,
      email: DESIGNATED_SUPER_ADMIN_EMAIL,
      neonAuthUserId: neonRec?.id || profile.neon_auth_user_id,
      emailVerified: true,
    });

    return NextResponse.json({ ok: true, message: 'Designated Super Administrator mapping verified and synchronized.' });
  }

  if (action === 'revoke_expired_temp') {
    const expired = await dbQuery<{ id: string }>(
      `update public.user_profiles
       set role = coalesce(previous_role, 'viewer'),
           custom_permissions = coalesce(previous_custom_permissions, '[]'::jsonb),
           previous_role = null,
           previous_custom_permissions = null,
           role_temp_start_at = null,
           role_temp_expires_at = null,
           updated_at = now()
       where role_temp_expires_at is not null
         and role_temp_expires_at <= now()
       returning id`
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'SUPER_ADMIN_EXPIRED_TEMP_SWEEP',
      targetTable: 'user_profiles',
      details: { restoredCount: expired.length },
    });

    return NextResponse.json({ ok: true, restoredCount: expired.length });
  }

  if (action === 'appoint_role_confirmed') {
    const targetUserId = String(body.targetUserId || '').trim();
    const targetRole = String(body.role || '') as RoleName;
    const currentPassword = String(body.currentPassword || '');
    const confirmationPhrase = String(body.confirmationPhrase || '').trim().toUpperCase();

    if (!targetUserId || !targetRole) {
      return NextResponse.json({ error: 'Target user and role are required.' }, { status: 400 });
    }
    if (!currentPassword) {
      return NextResponse.json(
        { error: 'Re-enter your Super Administrator password to confirm role appointments.' },
        { status: 400 }
      );
    }

    const actorRow = await dbQueryOne<{ password_hash: string | null }>(
      `select password_hash from public.user_profiles where id = $1`,
      [auth.profile.id]
    );
    const passOk = actorRow?.password_hash ? await bcrypt.compare(currentPassword, actorRow.password_hash) : false;
    if (!passOk) {
      return NextResponse.json({ error: 'Super Administrator password verification failed.' }, { status: 403 });
    }

    const target = await dbQueryOne<{ id: string; email: string; full_name: string; role: RoleName }>(
      `select id, email, full_name, role from public.user_profiles where id = $1`,
      [targetUserId]
    );
    if (!target) {
      return NextResponse.json({ error: 'Target user not found.' }, { status: 404 });
    }
    if (target.email.trim().toLowerCase() === DESIGNATED_SUPER_ADMIN_EMAIL) {
      return NextResponse.json(
        { error: 'The permanent designated Super Administrator account cannot be altered.' },
        { status: 403 }
      );
    }
    if (target.id === auth.profile.id) {
      return NextResponse.json(
        { error: 'You cannot alter or demote your own active Super Administrator role.' },
        { status: 400 }
      );
    }

    if (isSuperAdminRole(targetRole) && confirmationPhrase !== 'CONFIRM') {
      return NextResponse.json(
        { error: 'Type CONFIRM to explicitly authorize appointing another Super Administrator.' },
        { status: 400 }
      );
    }

    const updated = await dbQueryOne(
      `update public.user_profiles
       set role = $1,
           previous_role = null,
           previous_custom_permissions = null,
           role_temp_start_at = null,
           role_temp_expires_at = null,
           updated_at = now()
       where id = $2
       returning id, full_name, email, role`,
      [targetRole, targetUserId]
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'SUPER_ADMIN_ROLE_APPOINTED',
      targetTable: 'user_profiles',
      targetId: targetUserId,
      details: { previousRole: target.role, newRole: targetRole },
    });

    await sendMinistryNotification({
      title: 'Leadership Role Appointment',
      body: `The Super Administrator updated your CTGM portal role to ${ROLE_LABELS[targetRole] || targetRole}.`,
      category: 'role_change',
      targetUrl: targetRole === 'viewer' ? '/profile' : '/studio',
      audience: 'individual',
      recipientUserId: targetUserId,
      senderId: actorUuid,
      senderName: auth.profile.full_name,
    }).catch(() => undefined);

    return NextResponse.json({ ok: true, user: updated });
  }

  return NextResponse.json({ error: 'Unsupported Super Administrator action.' }, { status: 400 });
}
