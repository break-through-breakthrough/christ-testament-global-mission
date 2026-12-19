import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { writeAuditLog } from '@/lib/auth-server';
import { getSiteBaseUrl } from '@/lib/site-config';

const GENERIC_OK_MSG =
  'If an account with that email address exists, we have sent password reset instructions to your inbox. Please check Gmail and your Spam folder.';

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
}): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY is not configured.' };
  const from = process.env.EMAIL_FROM?.trim() || 'Christ Testament Global Mission <onboarding@resend.dev>';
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
            <p style="color:#334155;font-size:14px;line-height:1.5;">We received a request to reset your CTGM password. Click the button below to create a new password. This link expires in 1 hour and can be used only once.</p>
            <p style="margin:24px 0;">
              <a href="${params.resetUrl}" style="background:#161e2e;color:#f4dda8;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:700;font-size:13px;display:inline-block;">RESET MY PASSWORD</a>
            </p>
            <p style="color:#64748b;font-size:12px;line-height:1.5;">If you did not request this, you can safely ignore this email.</p>
          </div>
        `,
      }),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      return {
        ok: false,
        error: String(detail?.message || detail?.error || `Email provider returned HTTP ${res.status}.`),
      };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Email provider request failed.' };
  }
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Authentication database is not configured yet.' },
      { status: 503 }
    );
  }

  // NEVER pretend an email was sent when no email delivery system is configured
  const neonAuthUrl = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, '');
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (!neonAuthUrl && !resendApiKey) {
    return NextResponse.json(
      {
        error:
          'Password reset email delivery is not configured on the server yet. An administrator must configure RESEND_API_KEY and EMAIL_FROM (or NEON_AUTH_BASE_URL) in Vercel Environment Variables before reset emails can be delivered to Gmail.',
      },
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

    // Non-enumerating response when account does not exist or is inactive
    if (!user || !user.is_active) {
      return NextResponse.json({ ok: true, message: GENERIC_OK_MSG });
    }

    const baseUrl = getSiteBaseUrl();
    let delivered = false;
    let deliveryError: string | undefined;

    // Generate single-use SHA-256 hashed token (1 hour expiry)
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    await dbQuery(
      `update public.password_reset_tokens set used_at = now() where user_id = $1 and used_at is null`,
      [user.id]
    );
    await dbQuery(
      `insert into public.password_reset_tokens (user_id, token_hash, expires_at, requested_ip)
       values ($1, $2, now() + interval '1 hour', $3)`,
      [user.id, tokenHash, ip]
    );

    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    // 1. Try Resend if configured
    if (resendApiKey) {
      const resendRes = await sendResetEmailViaResend({
        to: user.email,
        fullName: user.full_name,
        resetUrl,
      });
      if (resendRes.ok) {
        delivered = true;
      } else {
        deliveryError = resendRes.error;
      }
    }

    // 2. Try Neon Auth forget-password if configured and not yet delivered
    if (!delivered && neonAuthUrl) {
      try {
        const naRes = await fetch(`${neonAuthUrl}/forget-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: user.email,
            redirectTo: `${baseUrl}/reset-password`,
          }),
        });
        if (naRes.ok) {
          delivered = true;
        } else {
          const d = await naRes.json().catch(() => ({}));
          deliveryError = String(d?.message || d?.error || `Neon Auth returned HTTP ${naRes.status}.`);
        }
      } catch (err) {
        deliveryError = err instanceof Error ? err.message : 'Neon Auth recovery request failed.';
      }
    }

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
      action: delivered ? 'PASSWORD_RESET_EMAIL_SENT' : 'PASSWORD_RESET_EMAIL_FAILED',
      targetTable: 'user_profiles',
      targetId: user.id,
      details: {
        delivered,
        providerError: deliveryError || null,
      },
    });

    if (!delivered) {
      return NextResponse.json(
        {
          error: `Could not deliver password reset email right now (${deliveryError || 'email provider error'}). Please try again later or contact CTGM Administration.`,
        },
        { status: 502 }
      );
    }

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
