import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { SESSION_COOKIE, writeAuditLog } from '@/lib/auth-server';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw.trim()).digest('hex');
}

function validateStrongPassword(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ valid: false, error: 'Database not configured.' }, { status: 503 });
  }
  const { searchParams } = new URL(request.url);
  const rawToken = searchParams.get('token') || '';
  if (!rawToken || rawToken.length < 16) {
    return NextResponse.json({ valid: false, error: 'Invalid or missing reset link.' }, { status: 400 });
  }

  const tokenHash = hashToken(rawToken);
  const row = await dbQueryOne<{ id: string; used_at: string | null; expires_at: string }>(
    `select id, used_at, expires_at
     from public.password_reset_tokens
     where token_hash = $1
     limit 1`,
    [tokenHash]
  );

  if (!row) {
    return NextResponse.json({ valid: false, error: 'This reset link is invalid.' }, { status: 404 });
  }
  if (row.used_at) {
    return NextResponse.json({ valid: false, error: 'This reset link has already been used.' }, { status: 410 });
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return NextResponse.json({ valid: false, error: 'This reset link has expired. Please request a new one.' }, { status: 410 });
  }

  return NextResponse.json({ valid: true });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const rawToken = String(body.token || '').trim();
    const newPassword = String(body.newPassword || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (!rawToken || rawToken.length < 16) {
      return NextResponse.json({ error: 'Invalid or missing reset token.' }, { status: 400 });
    }
    if (newPassword !== confirmPassword) {
      return NextResponse.json({ error: 'Passwords do not match.' }, { status: 400 });
    }
    const strengthErr = validateStrongPassword(newPassword);
    if (strengthErr) {
      return NextResponse.json({ error: strengthErr }, { status: 400 });
    }

    const tokenHash = hashToken(rawToken);
    const tokenRow = await dbQueryOne<{
      id: string;
      user_id: string;
      used_at: string | null;
      expires_at: string;
    }>(
      `select id, user_id, used_at, expires_at
       from public.password_reset_tokens
       where token_hash = $1
       limit 1`,
      [tokenHash]
    );

    if (!tokenRow) {
      return NextResponse.json({ error: 'This password reset link is invalid.' }, { status: 404 });
    }
    if (tokenRow.used_at) {
      return NextResponse.json({ error: 'This password reset link has already been used.' }, { status: 410 });
    }
    if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: 'This password reset link has expired. Please request a new link.' }, { status: 410 });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    // Update password and bump session_version to revoke all existing sessions
    await dbQuery(
      `update public.user_profiles
       set password_hash = $1,
           session_version = coalesce(session_version, 1) + 1,
           updated_at = now()
       where id = $2`,
      [passwordHash, tokenRow.user_id]
    );

    // Invalidate all reset tokens for this user
    await dbQuery(
      `update public.password_reset_tokens
       set used_at = now()
       where user_id = $1 and used_at is null`,
      [tokenRow.user_id]
    );

    const user = await dbQueryOne<{ email: string; role: string }>(
      `select email, role from public.user_profiles where id = $1 limit 1`,
      [tokenRow.user_id]
    );

    await writeAuditLog({
      actor: user
        ? {
            id: tokenRow.user_id,
            full_name: user.email,
            email: user.email,
            role: user.role as 'viewer',
            custom_permissions: [],
            notifications_enabled: true,
            is_active: true,
            created_at: new Date().toISOString(),
          }
        : null,
      action: 'PASSWORD_RESET_COMPLETED',
      targetTable: 'user_profiles',
      targetId: tokenRow.user_id,
      details: { sessionsRevoked: true },
    });

    const response = NextResponse.json({
      ok: true,
      message: 'Your password has been updated successfully. Please sign in with your new password.',
    });
    response.cookies.delete(SESSION_COOKIE);
    return response;
  } catch {
    return NextResponse.json({ error: 'Unable to reset password right now.' }, { status: 500 });
  }
}
