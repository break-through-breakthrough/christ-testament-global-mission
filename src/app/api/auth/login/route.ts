import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { SESSION_COOKIE, getSessionUserProfile, signSessionToken, writeAuditLog } from '@/lib/auth-server';
import { DESIGNATED_SUPER_ADMIN_EMAIL } from '@/lib/permissions';
import {
  findNeonAuthUserByEmail,
  getNeonAuthBaseUrl,
  reconcileDesignatedSuperAdmin,
  signInNeonAuth,
} from '@/lib/neon-auth';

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

    const neonSignIn = await signInNeonAuth({ email, password });
    const neonDbRecord = await findNeonAuthUserByEmail(email);
    const neonIdentity = neonSignIn.user || neonDbRecord;

    if (neonSignIn.unverified && email === DESIGNATED_SUPER_ADMIN_EMAIL) {
      return NextResponse.json(
        {
          error:
            'Please verify christtestamentglobalmission@gmail.com using the verification link sent by Neon Auth before signing in.',
        },
        { status: 403 }
      );
    }

    let user = await dbQueryOne<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      password_hash: string | null;
      is_active: boolean;
      email_verified: boolean;
      neon_auth_user_id: string | null;
    }>(
      `select id, email, full_name, role, password_hash, is_active,
              coalesce(email_verified, false) as email_verified, neon_auth_user_id
       from public.user_profiles
       where lower(trim(email)) = $1
       limit 1`,
      [email]
    );

    if (!user && neonSignIn.user) {
      const hash = await bcrypt.hash(password, 12);
      const isDesignatedVerified =
        email === DESIGNATED_SUPER_ADMIN_EMAIL && Boolean(neonSignIn.user.emailVerified);
      user = await dbQueryOne<{
        id: string;
        email: string;
        full_name: string;
        role: string;
        password_hash: string | null;
        is_active: boolean;
        email_verified: boolean;
        neon_auth_user_id: string | null;
      }>(
        `insert into public.user_profiles
           (full_name, email, password_hash, role, position_title, neon_auth_user_id, email_verified, is_protected)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         returning id, email, full_name, role, password_hash, is_active, email_verified, neon_auth_user_id`,
        [
          neonSignIn.user.name || email.split('@')[0],
          email,
          hash,
          isDesignatedVerified ? 'super_admin' : 'viewer',
          isDesignatedVerified ? 'Permanent Super Administrator' : 'Registered Member',
          neonSignIn.user.id,
          Boolean(neonSignIn.user.emailVerified),
          isDesignatedVerified,
        ]
      );
    }

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid email or password. If you are a new member, click Register for Free first.' },
        { status: 401 }
      );
    }

    if (!user.is_active) {
      return NextResponse.json({ error: 'This account has been deactivated by administration.' }, { status: 403 });
    }

    // Verify credentials against Neon Auth first when available, or local bcrypt hash
    if (neonSignIn.user) {
      const hash = await bcrypt.hash(password, 12);
      await dbQuery(
        `update public.user_profiles
         set password_hash = $1,
             neon_auth_user_id = coalesce($2, neon_auth_user_id),
             email_verified = coalesce(email_verified, false) or $3,
             updated_at = now()
         where id = $4`,
        [hash, neonSignIn.user.id, Boolean(neonSignIn.user.emailVerified), user.id]
      );
    } else if (user.password_hash) {
      const ok = await bcrypt.compare(password, user.password_hash);
      if (!ok) {
        return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
      }
      if (neonIdentity) {
        await dbQuery(
          `update public.user_profiles
           set neon_auth_user_id = coalesce($1, neon_auth_user_id),
               email_verified = coalesce(email_verified, false) or $2,
               updated_at = now()
           where id = $3`,
          [neonIdentity.id, Boolean(neonIdentity.emailVerified), user.id]
        );
      }
    } else {
      return NextResponse.json(
        { error: 'Account profile found without a verified password. Use Password Reset or Register to complete setup.' },
        { status: 401 }
      );
    }

    const effectiveVerified =
      Boolean(user.email_verified) ||
      Boolean(neonIdentity?.emailVerified) ||
      (!getNeonAuthBaseUrl() && Boolean(user.password_hash));

    if (email === DESIGNATED_SUPER_ADMIN_EMAIL) {
      const promoted = await reconcileDesignatedSuperAdmin({
        userId: user.id,
        email,
        neonAuthUserId: neonIdentity?.id || user.neon_auth_user_id,
        emailVerified: effectiveVerified,
      });
      if (promoted) {
        user.role = 'super_admin';
      } else if (!effectiveVerified) {
        return NextResponse.json(
          {
            error:
              'Verification pending: verify christtestamentglobalmission@gmail.com in Neon Auth to activate your permanent Super Administrator access.',
          },
          { status: 403 }
        );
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

    const response = NextResponse.json({ ok: true, role: user.role });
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
  const newPassword = String(body.newPassword || '');
  if (newPassword.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await dbQuery(
    `update public.user_profiles set password_hash = $1, updated_at = now() where id = $2`,
    [hash, profile.id]
  );

  await writeAuditLog({
    actor: profile,
    action: 'USER_PASSWORD_UPDATED',
    targetTable: 'user_profiles',
    targetId: profile.id,
  });

  return NextResponse.json({ ok: true });
}
