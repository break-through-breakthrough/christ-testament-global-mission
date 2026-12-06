import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import {
  completeNeonAuthPasswordReset,
  getNeonAuthBaseUrl,
  requestNeonAuthPasswordReset,
  sendNeonAuthVerificationEmail,
} from '@/lib/neon-auth';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const action = String(body.action || 'request_reset');
    const origin = new URL(request.url).origin;

    if (action === 'request_reset') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return NextResponse.json({ error: 'Enter a valid registered email address.' }, { status: 400 });
      }

      const existing = await dbQueryOne<{ id: string }>(
        `select id from public.user_profiles where lower(trim(email)) = $1 limit 1`,
        [email]
      );

      await dbQuery(
        `insert into public.audit_logs (actor_id, actor_email, actor_role, action, target_table, target_id, details)
         values ($1, $2, 'recovery', 'PASSWORD_RESET_REQUESTED', 'user_profiles', $1, $3::jsonb)`,
        [existing?.id || null, email, JSON.stringify({ neonAuthConfigured: Boolean(getNeonAuthBaseUrl()) })]
      );

      const resetRes = await requestNeonAuthPasswordReset({
        email,
        redirectTo: `${origin}/reset-password`,
      });

      if (!resetRes.supported) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Neon Auth password-reset email provider (NEON_AUTH_BASE_URL) is not configured on this server. Contact the Super Administrator or restore access directly through Neon Auth Console verification.',
          },
          { status: 503 }
        );
      }

      // Always return a generic confirmation to prevent account enumeration
      return NextResponse.json({
        ok: true,
        message:
          'If this email is registered and verified in Neon Auth, password recovery instructions have been sent.',
      });
    }

    if (action === 'complete_reset') {
      const token = String(body.token || '').trim();
      const newPassword = String(body.newPassword || '');
      if (!token || newPassword.length < 8) {
        return NextResponse.json(
          { error: 'Valid verification token and a new password of at least 8 characters are required.' },
          { status: 400 }
        );
      }

      const completeRes = await completeNeonAuthPasswordReset({ token, newPassword });
      if (!completeRes.ok) {
        return NextResponse.json(
          { error: completeRes.error || 'Password reset token is invalid or expired.' },
          { status: 400 }
        );
      }

      await dbQuery(
        `insert into public.audit_logs (actor_role, action, target_table, details)
         values ('recovery', 'PASSWORD_RESET_COMPLETED_VIA_NEON_AUTH', 'user_profiles', '{}'::jsonb)`
      );

      return NextResponse.json({
        ok: true,
        message: 'Password updated cleanly in Neon Auth. You can now sign in with your new password.',
      });
    }

    if (action === 'resend_verification') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) {
        return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
      }
      const sent = await sendNeonAuthVerificationEmail({
        email,
        callbackURL: `${origin}/studio`,
      });
      await dbQuery(
        `insert into public.audit_logs (actor_email, actor_role, action, target_table, details)
         values ($1, 'recovery', 'EMAIL_VERIFICATION_SENT', 'user_profiles', $2::jsonb)`,
        [email, JSON.stringify({ sent })]
      );
      return NextResponse.json({
        ok: sent,
        message: sent
          ? 'Verification instructions sent to your email address via Neon Auth.'
          : 'Neon Auth email verification service is not configured yet.',
      });
    }

    return NextResponse.json({ error: 'Unsupported recovery action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Recovery operation failed.' },
      { status: 500 }
    );
  }
}
