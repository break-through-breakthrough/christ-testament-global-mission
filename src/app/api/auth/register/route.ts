import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { DESIGNATED_SUPER_ADMIN_EMAIL, isLeadershipRole, isSuperAdminRole } from '@/lib/permissions';
import { SESSION_COOKIE, signSessionToken, writeAuditLog } from '@/lib/auth-server';
import {
  findNeonAuthUserByEmail,
  getNeonAuthBaseUrl,
  sendNeonAuthVerificationEmail,
  signUpNeonAuth,
} from '@/lib/neon-auth';
import type { RoleName } from '@/lib/types';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Neon database is not configured yet. Add DATABASE_URL in Vercel Environment Variables.' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const requestedRole = (body.role || 'viewer') as RoleName;
    const department = body.department ? String(body.department).trim() : null;
    const leadershipCode = String(body.leadershipCode || '').trim();
    const origin = new URL(request.url).origin;

    if (!fullName || !email || !email.includes('@') || password.length < 8) {
      return NextResponse.json(
        { error: 'Full name, valid email address, and a password of at least 8 characters are required.' },
        { status: 400 }
      );
    }

    const existingUser = await dbQueryOne<{ id: string; password_hash: string | null }>(
      `select id, password_hash from public.user_profiles where lower(trim(email)) = $1 limit 1`,
      [email]
    );
    if (existingUser && existingUser.password_hash) {
      return NextResponse.json(
        { error: 'An account with this email address already exists. Please use Sign In instead.' },
        { status: 409 }
      );
    }

    // Never allow public or self-promoted Super Administrator assignment arbitrarily
    if (isSuperAdminRole(requestedRole) && email !== DESIGNATED_SUPER_ADMIN_EMAIL) {
      return NextResponse.json(
        { error: 'Members and administrators cannot register directly as Super Administrator.' },
        { status: 403 }
      );
    }

    let finalRole: RoleName = 'viewer';
    let validLeadershipCode = false;

    if (isLeadershipRole(requestedRole)) {
      if (!leadershipCode) {
        return NextResponse.json(
          { error: 'Leadership Authorization Code is required for leadership registration.' },
          { status: 403 }
        );
      }

      const secRow = await dbQueryOne<{ leadership_code_hash: string }>(
        `select leadership_code_hash from public.security_settings where id = 1`
      );
      const initialCode = process.env.INITIAL_LEADERSHIP_AUTH_CODE || 'CTGM-LEAD-2026';

      if (secRow?.leadership_code_hash) {
        validLeadershipCode = await bcrypt.compare(leadershipCode, secRow.leadership_code_hash);
      } else {
        validLeadershipCode = leadershipCode === initialCode;
        if (validLeadershipCode) {
          const codeHash = await bcrypt.hash(leadershipCode, 12);
          await dbQuery(
            `insert into public.security_settings (id, leadership_code_hash) values (1, $1)
             on conflict (id) do update set leadership_code_hash = excluded.leadership_code_hash`,
            [codeHash]
          );
        }
      }

      if (!validLeadershipCode) {
        return NextResponse.json(
          { error: 'Invalid Leadership Authorization Code. Contact Senior Administration.' },
          { status: 403 }
        );
      }

      finalRole = isSuperAdminRole(requestedRole) ? 'viewer' : requestedRole;
    }

    const isDesignatedOwner = email === DESIGNATED_SUPER_ADMIN_EMAIL;
    const neonConfigured = Boolean(getNeonAuthBaseUrl());
    const signUpRes = await signUpNeonAuth({
      fullName,
      email,
      password,
      callbackURL: `${origin}/studio`,
    });

    if (signUpRes.error && isDesignatedOwner) {
      return NextResponse.json({ error: signUpRes.error }, { status: 400 });
    }

    const neonIdentity = signUpRes.user || (await findNeonAuthUserByEmail(email));
    let emailVerified = Boolean(neonIdentity?.emailVerified);

    // Designated Super Administrator activation rules:
    // Must be verified via Neon Auth email verification OR Leadership Authorization Code when Neon Auth email is not configured.
    let requiresVerification = false;
    if (isDesignatedOwner) {
      if (neonConfigured && !emailVerified) {
        await sendNeonAuthVerificationEmail({
          email,
          callbackURL: `${origin}/studio`,
        }).catch(() => false);
        requiresVerification = true;
        finalRole = 'viewer';
      } else if (emailVerified || (!neonConfigured && validLeadershipCode)) {
        emailVerified = true;
        finalRole = 'super_admin';
      } else {
        requiresVerification = true;
        finalRole = 'viewer';
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const positionTitle =
      finalRole === 'super_admin'
        ? 'Permanent Super Administrator'
        : finalRole === 'viewer'
        ? 'Registered Member'
        : 'Leadership Personnel';

    let userRow: { id: string } | null = null;
    if (existingUser && !existingUser.password_hash) {
      userRow = await dbQueryOne<{ id: string }>(
        `update public.user_profiles
         set full_name = $1,
             password_hash = $2,
             role = $3,
             neon_auth_user_id = coalesce($4, neon_auth_user_id),
             email_verified = coalesce(email_verified, false) or $5,
             is_protected = $6,
             updated_at = now()
         where id = $7
         returning id`,
        [
          fullName,
          passwordHash,
          finalRole,
          neonIdentity?.id || null,
          emailVerified,
          finalRole === 'super_admin',
          existingUser.id,
        ]
      );
    } else if (neonIdentity?.id && /^[0-9a-f-]{36}$/i.test(neonIdentity.id)) {
      userRow = await dbQueryOne<{ id: string }>(
        `insert into public.user_profiles
           (id, full_name, email, password_hash, role, department, position_title, neon_auth_user_id, email_verified, is_protected)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         on conflict (lower(email)) do update set
           full_name = excluded.full_name,
           password_hash = excluded.password_hash,
           neon_auth_user_id = coalesce(excluded.neon_auth_user_id, public.user_profiles.neon_auth_user_id),
           email_verified = public.user_profiles.email_verified or excluded.email_verified,
           updated_at = now()
         returning id`,
        [
          neonIdentity.id,
          fullName,
          email,
          passwordHash,
          finalRole,
          department,
          positionTitle,
          neonIdentity.id,
          emailVerified,
          finalRole === 'super_admin',
        ]
      );
    } else {
      userRow = await dbQueryOne<{ id: string }>(
        `insert into public.user_profiles
           (full_name, email, password_hash, role, department, position_title, neon_auth_user_id, email_verified, is_protected)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         returning id`,
        [
          fullName,
          email,
          passwordHash,
          finalRole,
          department,
          positionTitle,
          neonIdentity?.id || null,
          emailVerified,
          finalRole === 'super_admin',
        ]
      );
    }

    if (!userRow) {
      return NextResponse.json({ error: 'Unable to save member profile in Neon.' }, { status: 500 });
    }

    await writeAuditLog({
      actor: {
        id: userRow.id,
        full_name: fullName,
        email,
        role: finalRole,
        custom_permissions: [],
        notifications_enabled: true,
        is_active: true,
        created_at: new Date().toISOString(),
      },
      action:
        finalRole === 'super_admin'
          ? 'DESIGNATED_SUPER_ADMIN_REGISTERED'
          : isLeadershipRole(finalRole)
          ? 'LEADERSHIP_REGISTERED'
          : 'VIEWER_REGISTERED',
      targetTable: 'user_profiles',
      targetId: userRow.id,
      details: { role: finalRole, department, requiresVerification },
    });

    if (requiresVerification) {
      return NextResponse.json({
        ok: true,
        requiresVerification: true,
        role: finalRole,
        message:
          'Account registered! Please verify your email address via Neon Auth verification email (or enter the Leadership Authorization Code if local verification is used) and then sign in to activate Super Administrator access.',
      });
    }

    await dbQuery(
      `update public.user_profiles
       set last_login_at = now(),
           login_count = greatest(coalesce(login_count, 0), 1),
           updated_at = now()
       where id = $1`,
      [userRow.id]
    );

    const thirtyDaysSec = 30 * 24 * 60 * 60;
    const expiresAt = Date.now() + thirtyDaysSec * 1000;
    const token = signSessionToken(userRow.id, expiresAt);

    const response = NextResponse.json({
      ok: true,
      role: finalRole,
      message: 'Account created and signed in.',
    });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: thirtyDaysSec,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration error.' },
      { status: 500 }
    );
  }
}
