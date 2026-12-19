import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { QUICK_PIN_COOKIE, SESSION_COOKIE, getSessionUserProfile, signSessionToken, writeAuditLog } from '@/lib/auth-server';

async function verifyWithNeonAuth(email: string, password: string): Promise<{ name?: string; id?: string } | null> {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) return null;
  try {
    const res = await fetch(`${baseUrl}/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return {
      name: data?.user?.name ? String(data.user.name) : undefined,
      id: data?.user?.id ? String(data.user.id) : undefined,
    };
  } catch {
    return null;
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
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    let user = await dbQueryOne<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      password_hash: string | null;
      is_active: boolean;
    }>(
      `select id, email, full_name, role, password_hash, is_active
       from public.user_profiles
       where lower(trim(email)) = $1
       limit 1`,
      [email]
    );

    if (!user) {
      // Check Neon Auth if configured and sync profile automatically
      const neonAuthUser = await verifyWithNeonAuth(email, password);
      if (neonAuthUser) {
        const hash = await bcrypt.hash(password, 12);
        user = await dbQueryOne<{
          id: string;
          email: string;
          full_name: string;
          role: string;
          password_hash: string | null;
          is_active: boolean;
        }>(
          `insert into public.user_profiles (full_name, email, password_hash, role, position_title)
           values ($1, $2, $3, 'viewer', 'Registered Member')
           returning id, email, full_name, role, password_hash, is_active`,
          [neonAuthUser.name || email.split('@')[0], email, hash]
        );
      }
    }

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid email or password. If you are a new member, click Register first to create your account.' },
        { status: 401 }
      );
    }

    if (!user.is_active) {
      return NextResponse.json({ error: 'This account has been deactivated by administration.' }, { status: 403 });
    }

    if (!user.password_hash) {
      const neonAuthUser = await verifyWithNeonAuth(email, password);
      if (neonAuthUser) {
        const hash = await bcrypt.hash(password, 12);
        await dbQuery(`update public.user_profiles set password_hash = $1 where id = $2`, [hash, user.id]);
      } else {
        return NextResponse.json(
          { error: 'Account profile found without a local password. Click Register with this email to set your password.' },
          { status: 401 }
        );
      }
    } else {
      const ok = await bcrypt.compare(password, user.password_hash);
      if (!ok) {
        return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
      }
    }

    await dbQuery(
      `update public.user_profiles
       set last_login_at = now(),
           login_count = coalesce(login_count, 0) + 1,
           updated_at = now()
       where id = $1`,
      [user.id]
    );

    const thirtyDaysSec = 30 * 24 * 60 * 60;
    const expiresAt = Date.now() + thirtyDaysSec * 1000;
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

    const isHttps =
      request.url.startsWith('https://') ||
      request.headers.get('x-forwarded-proto') === 'https';

    const response = NextResponse.json({ ok: true, role: user.role });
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
      { error: err instanceof Error ? err.message : 'Sign-in failed.' },
      { status: 500 }
    );
  }
}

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
  const currentPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');
  const confirmPassword = String(body.confirmPassword || '');

  if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return NextResponse.json(
      { error: 'New password must be at least 8 characters and include both letters and numbers.' },
      { status: 400 }
    );
  }

  if (confirmPassword && newPassword !== confirmPassword) {
    return NextResponse.json({ error: 'New password and confirm password do not match.' }, { status: 400 });
  }

  const row = await dbQueryOne<{ password_hash: string | null }>(
    `select password_hash from public.user_profiles where id = $1 limit 1`,
    [profile.id]
  );

  if (row?.password_hash) {
    if (!currentPassword) {
      return NextResponse.json({ error: 'Please enter your current password.' }, { status: 400 });
    }
    const matches = await bcrypt.compare(currentPassword, row.password_hash);
    if (!matches) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 403 });
    }
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await dbQuery(
    `update public.user_profiles
     set password_hash = $1,
         session_version = coalesce(session_version, 1) + 1,
         updated_at = now()
     where id = $2`,
    [hash, profile.id]
  );

  await writeAuditLog({
    actor: profile,
    action: 'PASSWORD_CHANGED',
    targetTable: 'user_profiles',
    targetId: profile.id,
  });

  return NextResponse.json({ ok: true });
}
