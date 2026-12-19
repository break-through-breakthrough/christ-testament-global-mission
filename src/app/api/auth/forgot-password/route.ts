import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { writeAuditLog } from '@/lib/auth-server';
import { getSiteBaseUrl } from '@/lib/site-config';

const GENERIC_OK_MSG =
  'If an account with that email address exists, we have sent password reset instructions. Please check your inbox and spam folder.';

const recentRequests = new Map<string, number[]>();

function isRateLimited(key: string, maxPerWindow = 5, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const list = (recentRequests.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= maxPerWindow) {
    recentRequests.set(key, list);
    return true;
  }
  list.push(now);
  recentRequests.set(key, list);
  return false;
}

async function sendResetEmailViaResend(params: {
  to: string;
  fullName: string;
  resetUrl: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;
  const from = process.env.EMAIL_FROM?.trim() || 'CTGM <noreply@ctgm.org>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: 'Reset Your CTGM Account Password',
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:8px;background:#faf9f6;">
            <div style="color:#8b6f3e;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">Christ Testament Global Mission</div>
            <h2 style="color:#161e2e;margin:8px 0 12px;">Password Reset Request</h2>
            <p style="color:#334155;font-size:14px;line-height:1.5;">Hello ${params.fullName || 'Member'},</p>
            <p style="color:#334155;font-size:14px;line-height:1.5;">We received a request to reset the password for your CTGM account. Click the button below to create a new password. This secure link expires in 1 hour and works only once.</p>
            <p style="margin:24px 0;">
              <a href="${params.resetUrl}" style="background:#161e2e;color:#f4dda8;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:700;font-size:13px;display:inline-block;">RESET MY PASSWORD</a>
            </p>
            <p style="color:#64748b;font-size:12px;line-height:1.5;">If you did not request a password reset, you can safely ignore this email. Your existing password remains unchanged.</p>
          </div>
        `,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Authentication database is not configured yet.' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return NextResponse.json({ error: 'Please enter a valid registered email address.' }, { status: 400 });
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      'unknown';

    if (isRateLimited(`ip:${ip}`, 10) || isRateLimited(`email:${email}`, 4)) {
      return NextResponse.json(
        { error: 'Too many password reset requests. Please wait a few minutes before trying again.' },
        { status: 429 }
      );
    }

    const user = await dbQueryOne<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      auth_provider: string | null;
      password_hash: string | null;
      is_active: boolean;
    }>(
      `select id, email, full_name, role, auth_provider, password_hash, is_active
       from public.user_profiles
       where lower(trim(email)) = $1
       limit 1`,
      [email]
    );

    // Always return identical non-enumerating success message
    if (!user || !user.is_active) {
      return NextResponse.json({ ok: true, message: GENERIC_OK_MSG });
    }

    const baseUrl = getSiteBaseUrl();

    // 1. Trigger Neon Auth password recovery when NEON_AUTH_BASE_URL is configured
    const neonAuthUrl = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, '');
    if (neonAuthUrl) {
      try {
        await fetch(`${neonAuthUrl}/forget-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: user.email,
            redirectTo: `${baseUrl}/reset-password`,
          }),
        });
      } catch {
        // continue with secure token fallback
      }
    }

    // 2. Generate single-use hashed token (1 hour expiry) — never store plaintext token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await dbQuery(
      `update public.password_reset_tokens
       set used_at = now()
       where user_id = $1 and used_at is null`,
      [user.id]
    );

    await dbQuery(
      `insert into public.password_reset_tokens (user_id, token_hash, expires_at, requested_ip)
       values ($1, $2, now() + interval '1 hour', $3)`,
      [user.id, tokenHash, ip]
    );

    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const emailSent = await sendResetEmailViaResend({
      to: user.email,
      fullName: user.full_name,
      resetUrl,
    });

    await writeAuditLog({
      actor: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role as 'viewer',
        custom_permissions: [],
        notifications_enabled: true,
        is_active: true,
        created_at: new Date().toISOString(),
      },
      action: 'PASSWORD_RESET_REQUESTED',
      targetTable: 'user_profiles',
      targetId: user.id,
      details: {
        emailSent,
        neonAuthConfigured: Boolean(neonAuthUrl),
        socialOnlyAccount: !user.password_hash && user.auth_provider !== 'email',
      },
    });

    return NextResponse.json({
      ok: true,
      message: GENERIC_OK_MSG,
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to process password reset request right now. Please try again.' },
      { status: 500 }
    );
  }
}
