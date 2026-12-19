import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { buildOAuthAuthorizeUrl, getConfiguredSocialProviders, signOAuthState, type SocialProviderId } from '@/lib/oauth';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const cleanProvider = String(provider || '').toLowerCase() as SocialProviderId;
  const configured = getConfiguredSocialProviders().some((p) => p.id === cleanProvider);
  if (!configured) {
    return NextResponse.json(
      { error: `Social login provider "${cleanProvider}" is not currently configured.` },
      { status: 400 }
    );
  }

  const url = new URL(request.url);
  const redirectTo = url.searchParams.get('redirect') || '/profile';
  const safeRedirect = redirectTo.startsWith('/') ? redirectTo : '/profile';

  const nonce = crypto.randomBytes(16).toString('hex');
  const state = signOAuthState({ provider: cleanProvider, nonce, redirectTo: safeRedirect });
  const authorizeUrl = buildOAuthAuthorizeUrl(cleanProvider, state, url.origin);

  if (!authorizeUrl) {
    return NextResponse.json(
      { error: `OAuth credentials for "${cleanProvider}" are incomplete.` },
      { status: 503 }
    );
  }

  const res = NextResponse.redirect(authorizeUrl);
  res.cookies.set('ctgm_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });
  return res;
}
