import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { QUICK_PIN_COOKIE, SESSION_COOKIE, signSessionToken, writeAuditLog } from '@/lib/auth-server';
import { getProviderCredentials, verifyOAuthState, type SocialProviderId } from '@/lib/oauth';

export const dynamic = 'force-dynamic';

interface NormalizedSocialProfile {
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  name: string;
  avatarUrl: string | null;
}

async function exchangeOAuthCode(
  provider: SocialProviderId,
  code: string,
  redirectUri: string
): Promise<NormalizedSocialProfile | null> {
  const creds = getProviderCredentials(provider);
  if (!creds.clientId || !creds.clientSecret) return null;

  if (provider === 'google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) return null;
    const tokenData = await tokenRes.json();
    const accessToken = tokenData?.access_token;
    if (!accessToken) return null;

    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!infoRes.ok) return null;
    const info = await infoRes.json();
    return {
      providerAccountId: String(info.sub || ''),
      email: info.email ? String(info.email).toLowerCase() : null,
      emailVerified: Boolean(info.email_verified),
      name: String(info.name || info.email || 'CTGM Member'),
      avatarUrl: info.picture ? String(info.picture) : null,
    };
  }

  if (provider === 'github') {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });
    if (!tokenRes.ok) return null;
    const tokenData = await tokenRes.json();
    const accessToken = tokenData?.access_token;
    if (!accessToken) return null;

    const userRes = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json' },
    });
    if (!userRes.ok) return null;
    const ghUser = await userRes.json();

    let primaryEmail: string | null = ghUser.email ? String(ghUser.email).toLowerCase() : null;
    let emailVerified = false;
    const emailsRes = await fetch('https://api.github.com/user/emails', {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json' },
    });
    if (emailsRes.ok) {
      const emails = (await emailsRes.json()) as Array<{ email: string; primary?: boolean; verified?: boolean }>;
      const chosen = emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified) || emails[0];
      if (chosen?.email) {
        primaryEmail = chosen.email.toLowerCase();
        emailVerified = Boolean(chosen.verified);
      }
    }

    return {
      providerAccountId: String(ghUser.id || ''),
      email: primaryEmail,
      emailVerified,
      name: String(ghUser.name || ghUser.login || 'CTGM Member'),
      avatarUrl: ghUser.avatar_url ? String(ghUser.avatar_url) : null,
    };
  }

  if (provider === 'facebook') {
    const tokenUrl = new URL('https://graph.facebook.com/v20.0/oauth/access_token');
    tokenUrl.searchParams.set('client_id', creds.clientId);
    tokenUrl.searchParams.set('client_secret', creds.clientSecret);
    tokenUrl.searchParams.set('redirect_uri', redirectUri);
    tokenUrl.searchParams.set('code', code);

    const tokenRes = await fetch(tokenUrl.toString());
    if (!tokenRes.ok) return null;
    const tokenData = await tokenRes.json();
    const accessToken = tokenData?.access_token;
    if (!accessToken) return null;

    const infoRes = await fetch(
      `https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(accessToken)}`
    );
    if (!infoRes.ok) return null;
    const info = await infoRes.json();
    return {
      providerAccountId: String(info.id || ''),
      email: info.email ? String(info.email).toLowerCase() : null,
      emailVerified: Boolean(info.email),
      name: String(info.name || 'CTGM Member'),
      avatarUrl: info.picture?.data?.url ? String(info.picture.data.url) : null,
    };
  }

  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const cleanProvider = String(provider || '').toLowerCase() as SocialProviderId;
  const reqUrl = new URL(request.url);
  const code = reqUrl.searchParams.get('code') || '';
  const stateParam = reqUrl.searchParams.get('state') || '';

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get('ctgm_oauth_state')?.value;
  const parsed = verifyOAuthState(stateParam);

  if (!code || !parsed || !stateCookie || stateCookie !== stateParam || parsed.provider !== cleanProvider) {
    return NextResponse.redirect(`${reqUrl.origin}/profile?authError=invalid_oauth_state`);
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.redirect(`${reqUrl.origin}/profile?authError=db_not_configured`);
  }

  const redirectUri = `${reqUrl.origin}/api/auth/oauth/${cleanProvider}/callback`;
  const profile = await exchangeOAuthCode(cleanProvider, code, redirectUri);
  if (!profile || !profile.providerAccountId) {
    return NextResponse.redirect(`${reqUrl.origin}/profile?authError=oauth_exchange_failed`);
  }

  if (!profile.email) {
    return NextResponse.redirect(`${reqUrl.origin}/profile?authError=email_required_from_provider`);
  }

  // 1. Check if this social account is already linked
  const existingLink = await dbQueryOne<{ user_id: string }>(
    `select user_id from public.connected_accounts
     where provider = $1 and provider_account_id = $2
     limit 1`,
    [cleanProvider, profile.providerAccountId]
  );

  let user: { id: string; email: string; role: string; is_active: boolean } | null = null;

  if (existingLink) {
    user = await dbQueryOne(
      `select id, email, role, is_active from public.user_profiles where id = $1 limit 1`,
      [existingLink.user_id]
    );
  } else {
    // 2. Duplicate prevention: match ONLY if email is verified by the provider
    const byEmail = await dbQueryOne<{ id: string; email: string; role: string; is_active: boolean }>(
      `select id, email, role, is_active from public.user_profiles where lower(trim(email)) = $1 limit 1`,
      [profile.email]
    );

    if (byEmail && !profile.emailVerified) {
      return NextResponse.redirect(`${reqUrl.origin}/profile?authError=verify_email_to_link`);
    }

    if (byEmail) {
      // Link verified social account to the existing member profile — preserving existing role/permissions!
      user = byEmail;
      await dbQuery(
        `insert into public.connected_accounts (user_id, provider, provider_account_id, provider_email, provider_email_verified)
         values ($1, $2, $3, $4, $5)
         on conflict (provider, provider_account_id) do nothing`,
        [user.id, cleanProvider, profile.providerAccountId, profile.email, profile.emailVerified]
      );
    } else {
      // Create new ordinary member ('viewer') — social login never auto-grants leadership privileges
      user = await dbQueryOne<{ id: string; email: string; role: string; is_active: boolean }>(
        `insert into public.user_profiles (full_name, email, avatar_url, role, position_title, auth_provider, email_verified)
         values ($1, $2, $3, 'viewer', 'Registered Member', $4, $5)
         returning id, email, role, is_active`,
        [profile.name, profile.email, profile.avatarUrl, cleanProvider, profile.emailVerified]
      );
      if (user) {
        await dbQuery(
          `insert into public.connected_accounts (user_id, provider, provider_account_id, provider_email, provider_email_verified)
           values ($1, $2, $3, $4, $5)
           on conflict (provider, provider_account_id) do nothing`,
          [user.id, cleanProvider, profile.providerAccountId, profile.email, profile.emailVerified]
        );
      }
    }
  }

  if (!user || !user.is_active) {
    return NextResponse.redirect(`${reqUrl.origin}/profile?authError=account_disabled`);
  }

  await dbQuery(
    `update public.user_profiles
     set last_login_at = now(), login_count = coalesce(login_count, 0) + 1, updated_at = now()
     where id = $1`,
    [user.id]
  );

  await writeAuditLog({
    actor: {
      id: user.id,
      full_name: profile.name,
      email: user.email,
      role: user.role as 'viewer',
      custom_permissions: [],
      notifications_enabled: true,
      is_active: true,
      created_at: new Date().toISOString(),
    },
    action: 'SOCIAL_LOGIN_SUCCESS',
    targetTable: 'user_profiles',
    targetId: user.id,
    details: { provider: cleanProvider },
  });

  const thirtyDaysSec = 30 * 24 * 60 * 60;
  const token = signSessionToken(user.id, Date.now() + thirtyDaysSec * 1000);
  const res = NextResponse.redirect(`${reqUrl.origin}${parsed.redirectTo}`);
  res.cookies.delete('ctgm_oauth_state');
  res.cookies.delete(QUICK_PIN_COOKIE);
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: thirtyDaysSec,
  });
  return res;
}
