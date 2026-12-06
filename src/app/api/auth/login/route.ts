import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { SESSION_COOKIE, getSessionUserProfile, signSessionToken, writeAuditLog } from '@/lib/auth-server';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Neon database is not configured yet. Add DATABASE_URL to .env.local.' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const user = await dbQueryOne<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      password_hash: string | null;
      is_active: boolean;
    }>(
      `select id, email, full_name, role, password_hash, is_active
       from public.user_profiles
       where lower(email) = $1
       limit 1`,
      [email]
    );

    if (!user || !user.password_hash) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }
    if (!user.is_active) {
      return NextResponse.json({ error: 'This account has been deactivated by administration.' }, { status: 403 });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
    const token = signSessionToken(user.id, expiresAt);

    await writeAuditLog({
      actor: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role as never,
        custom_permissions: [],
        notifications_enabled: true,
        is_active: true,
        created_at: '',
      },
      action: 'USER_SIGNED_IN',
      targetTable: 'user_profiles',
      targetId: user.id,
    });

    const response = NextResponse.json({ ok: true });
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
      { error: err instanceof Error ? err.message : 'Sign-in failed.' },
      { status: 500 }
    );
  }
}

// Signed-in user password update
export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const profile = await getSessionUserProfile();
  if (!profile || profile.id === 'manager-quick-pin') {
    return NextResponse.json(
      { error: 'Sign in with your personal email account to update an account password.' },
      { status: 401 }
    );
  }

  const body = await request.json();
  const newPassword = String(body.newPassword || '');
  if (newPassword.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await dbQuery(
    `update public.user_profiles set password_hash = $1, updated_at = now() where id = $2`,
    [hash, profile.id]
  );

  return NextResponse.json({ ok: true });
}
