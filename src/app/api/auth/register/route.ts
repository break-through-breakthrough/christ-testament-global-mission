import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { isLeadershipRole } from '@/lib/permissions';
import { QUICK_PIN_COOKIE, SESSION_COOKIE, signSessionToken, writeAuditLog } from '@/lib/auth-server';
import type { RoleName } from '@/lib/types';

async function syncNeonAuthSignUp(params: {
  fullName: string;
  email: string;
  password: string;
}): Promise<{ externalId?: string; error?: string }> {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) return {};
  try {
    const res = await fetch(`${baseUrl}/sign-up/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: params.fullName,
        email: params.email,
        password: params.password,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { error: String(data?.message || data?.error || 'Neon Auth sign-up rejected.') };
    }
    const externalId = data?.user?.id ? String(data.user.id) : undefined;
    return { externalId };
  } catch {
    return {};
  }
}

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

    if (!fullName || !email || !email.includes('@') || password.length < 8) {
      return NextResponse.json(
        { error: 'Full name, valid email address, and a password of at least 8 characters are required.' },
        { status: 400 }
      );
    }

    const existingUser = await dbQueryOne<{ id: string; password_hash: string | null }>(
      `select id, password_hash from public.user_profiles where lower(email) = $1 limit 1`,
      [email]
    );
    if (existingUser && existingUser.password_hash) {
      return NextResponse.json(
        { error: 'An account with this email address already exists. Please use Sign In instead.' },
        { status: 409 }
      );
    }

    let finalRole: RoleName = 'viewer';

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

      let valid = false;
      const initialCode = process.env.INITIAL_LEADERSHIP_AUTH_CODE || 'CTGM-LEAD-2026';
      if (secRow?.leadership_code_hash) {
        valid = await bcrypt.compare(leadershipCode, secRow.leadership_code_hash);
      } else {
        valid = leadershipCode === initialCode;
        if (valid) {
          const codeHash = await bcrypt.hash(leadershipCode, 12);
          await dbQuery(
            `insert into public.security_settings (id, leadership_code_hash) values (1, $1)
             on conflict (id) do update set leadership_code_hash = excluded.leadership_code_hash`,
            [codeHash]
          );
        }
      }

      if (!valid) {
        return NextResponse.json(
          { error: 'Invalid Leadership Authorization Code. Contact Senior Administration.' },
          { status: 403 }
        );
      }

      if (requestedRole === 'super_administrator') {
        const countRow = await dbQueryOne<{ cnt: string }>(
          `select count(*)::text as cnt from public.user_profiles where role = 'super_administrator'`
        );
        finalRole = Number(countRow?.cnt || 0) === 0 ? 'super_administrator' : 'administrator';
      } else {
        finalRole = requestedRole;
      }
    }

    // If Neon Auth (Better Auth endpoint) is configured, register there too
    const neonAuth = await syncNeonAuthSignUp({ fullName, email, password });
    const passwordHash = await bcrypt.hash(password, 12);

    let userRow: { id: string } | null = null;
    if (existingUser && !existingUser.password_hash) {
      // Complete password setup for a legacy/migrated profile without a password hash
      userRow = await dbQueryOne<{ id: string }>(
        `update public.user_profiles
         set full_name = $1, password_hash = $2, updated_at = now()
         where id = $3
         returning id`,
        [fullName, passwordHash, existingUser.id]
      );
    } else if (neonAuth.externalId && /^[0-9a-f-]{36}$/i.test(neonAuth.externalId)) {
      userRow = await dbQueryOne<{ id: string }>(
        `insert into public.user_profiles (id, full_name, email, password_hash, role, department, position_title, neon_auth_user_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (lower(email)) do update set
           full_name = excluded.full_name,
           password_hash = excluded.password_hash,
           neon_auth_user_id = coalesce(excluded.neon_auth_user_id, public.user_profiles.neon_auth_user_id),
           updated_at = now()
         returning id`,
        [
          neonAuth.externalId,
          fullName,
          email,
          passwordHash,
          finalRole,
          department,
          finalRole === 'viewer' ? 'Registered Member' : 'Leadership Personnel',
          neonAuth.externalId,
        ]
      );
    } else {
      userRow = await dbQueryOne<{ id: string }>(
        `insert into public.user_profiles (full_name, email, password_hash, role, department, position_title, neon_auth_user_id)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (lower(email)) do update set
           full_name = excluded.full_name,
           password_hash = excluded.password_hash,
           neon_auth_user_id = coalesce(excluded.neon_auth_user_id, public.user_profiles.neon_auth_user_id),
           updated_at = now()
         returning id`,
        [
          fullName,
          email,
          passwordHash,
          finalRole,
          department,
          finalRole === 'viewer' ? 'Registered Member' : 'Leadership Personnel',
          neonAuth.externalId || null,
        ]
      );
    }

    if (!userRow) {
      return NextResponse.json({ error: 'Unable to save member profile in Neon.' }, { status: 500 });
    }

    await dbQuery(
      `update public.user_profiles
       set last_login_at = now(),
           login_count = greatest(coalesce(login_count, 0), 1),
           updated_at = now()
       where id = $1`,
      [userRow.id]
    );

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
      action: isLeadershipRole(finalRole) ? 'LEADERSHIP_REGISTERED' : 'VIEWER_REGISTERED',
      targetTable: 'user_profiles',
      targetId: userRow.id,
      details: { role: finalRole, department },
    });

    const thirtyDaysSec = 30 * 24 * 60 * 60;
    const expiresAt = Date.now() + thirtyDaysSec * 1000;
    const token = signSessionToken(userRow.id, expiresAt);

    const isHttps =
      request.url.startsWith('https://') ||
      request.headers.get('x-forwarded-proto') === 'https';

    const response = NextResponse.json({
      ok: true,
      role: finalRole,
      message: 'Account created and signed in.',
    });
    response.cookies.delete(QUICK_PIN_COOKIE);
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: thirtyDaysSec,
      expires: new Date(expiresAt),
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration error.' },
      { status: 500 }
    );
  }
}
