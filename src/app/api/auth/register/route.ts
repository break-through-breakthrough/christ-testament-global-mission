import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { isLeadershipRole } from '@/lib/permissions';
import { SESSION_COOKIE, signSessionToken, writeAuditLog } from '@/lib/auth-server';
import type { RoleName } from '@/lib/types';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Neon database is not configured yet. Add DATABASE_URL in .env.local.' },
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

    if (!fullName || !email || password.length < 8) {
      return NextResponse.json(
        { error: 'Full name, valid email, and a password of at least 8 characters are required.' },
        { status: 400 }
      );
    }

    const existingUser = await dbQueryOne<{ id: string }>(
      `select id from public.user_profiles where lower(email) = $1 limit 1`,
      [email]
    );
    if (existingUser) {
      return NextResponse.json(
        { error: 'An account with that email address already exists.' },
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

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await dbQueryOne<{ id: string }>(
      `insert into public.user_profiles (full_name, email, password_hash, role, department, position_title)
       values ($1, $2, $3, $4, $5, $6)
       returning id`,
      [
        fullName,
        email,
        passwordHash,
        finalRole,
        department,
        finalRole === 'viewer' ? 'Registered Member' : 'Leadership Personnel',
      ]
    );

    if (!created) {
      return NextResponse.json({ error: 'Unable to register account.' }, { status: 500 });
    }

    await writeAuditLog({
      actor: {
        id: created.id,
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
      targetId: created.id,
      details: { role: finalRole, department },
    });

    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const token = signSessionToken(created.id, expiresAt);

    const response = NextResponse.json({ ok: true, role: finalRole });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration error.' },
      { status: 500 }
    );
  }
}
