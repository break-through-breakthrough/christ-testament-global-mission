import crypto from 'crypto';
import { getSiteBaseUrl } from './site-config';

export type SocialProviderId = 'google' | 'github' | 'facebook' | 'apple' | 'microsoft';

export interface SocialProviderDescriptor {
  id: SocialProviderId;
  label: string;
  configured: boolean;
  priority: number;
}

const PROVIDER_META: Record<SocialProviderId, { label: string; priority: number }> = {
  google: { label: 'Continue with Google', priority: 1 },
  github: { label: 'Continue with GitHub', priority: 2 },
  facebook: { label: 'Continue with Facebook', priority: 3 },
  apple: { label: 'Continue with Apple', priority: 4 },
  microsoft: { label: 'Continue with Microsoft', priority: 5 },
};

export function getProviderCredentials(provider: SocialProviderId): {
  clientId: string;
  clientSecret: string;
} {
  if (provider === 'google') {
    return {
      clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
      clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
    };
  }
  if (provider === 'github') {
    return {
      clientId: (process.env.GITHUB_CLIENT_ID || '').trim(),
      clientSecret: (process.env.GITHUB_CLIENT_SECRET || '').trim(),
    };
  }
  if (provider === 'facebook') {
    return {
      clientId: (process.env.FACEBOOK_CLIENT_ID || '').trim(),
      clientSecret: (process.env.FACEBOOK_CLIENT_SECRET || '').trim(),
    };
  }
  if (provider === 'apple') {
    return {
      clientId: (process.env.APPLE_CLIENT_ID || '').trim(),
      clientSecret: (process.env.APPLE_CLIENT_SECRET || '').trim(),
    };
  }
  return {
    clientId: (process.env.MICROSOFT_CLIENT_ID || '').trim(),
    clientSecret: (process.env.MICROSOFT_CLIENT_SECRET || '').trim(),
  };
}

export function getConfiguredSocialProviders(): SocialProviderDescriptor[] {
  const neonBase = (process.env.NEON_AUTH_BASE_URL || '').trim();
  const explicitNeonProviders = new Set(
    (process.env.NEON_AUTH_OAUTH_PROVIDERS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );

  const ids: SocialProviderId[] = ['google', 'github', 'facebook', 'apple', 'microsoft'];
  return ids
    .map((id) => {
      const creds = getProviderCredentials(id);
      const hasDirectOAuth = Boolean(creds.clientId && creds.clientSecret);
      const hasNeonOAuth = Boolean(neonBase && explicitNeonProviders.has(id));
      return {
        id,
        label: PROVIDER_META[id].label,
        priority: PROVIDER_META[id].priority,
        configured: hasDirectOAuth || hasNeonOAuth,
      };
    })
    .filter((p) => p.configured)
    .sort((a, b) => a.priority - b.priority);
}

export function signOAuthState(payload: {
  provider: SocialProviderId;
  nonce: string;
  redirectTo: string;
}): string {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    'ctgm-oauth-state-secret';
  const raw = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(raw).digest('base64url');
  return `${raw}.${sig}`;
}

export function verifyOAuthState(token: string | undefined): {
  provider: SocialProviderId;
  nonce: string;
  redirectTo: string;
} | null {
  if (!token || !token.includes('.')) return null;
  const [raw, sig] = token.split('.');
  const secret =
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    'ctgm-oauth-state-secret';
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('base64url');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed?.provider || !parsed?.nonce) return null;
    const safeRedirect =
      typeof parsed.redirectTo === 'string' && parsed.redirectTo.startsWith('/')
        ? parsed.redirectTo
        : '/profile';
    return {
      provider: parsed.provider as SocialProviderId,
      nonce: String(parsed.nonce),
      redirectTo: safeRedirect,
    };
  } catch {
    return null;
  }
}

export function buildOAuthAuthorizeUrl(
  provider: SocialProviderId,
  state: string,
  originOverride?: string
): string | null {
  const base = (originOverride || getSiteBaseUrl()).replace(/\/+$/, '');
  const redirectUri = `${base}/api/auth/oauth/${provider}/callback`;
  const creds = getProviderCredentials(provider);

  if (creds.clientId && creds.clientSecret) {
    if (provider === 'google') {
      const p = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
    }
    if (provider === 'github') {
      const p = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: redirectUri,
        scope: 'read:user user:email',
        state,
      });
      return `https://github.com/login/oauth/authorize?${p.toString()}`;
    }
    if (provider === 'facebook') {
      const p = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'public_profile,email',
        state,
      });
      return `https://www.facebook.com/v20.0/dialog/oauth?${p.toString()}`;
    }
    if (provider === 'apple') {
      const p = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'name email',
        response_mode: 'form_post',
        state,
      });
      return `https://appleid.apple.com/auth/authorize?${p.toString()}`;
    }
    if (provider === 'microsoft') {
      const p = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile User.Read',
        state,
      });
      return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${p.toString()}`;
    }
  }

  return null;
}
