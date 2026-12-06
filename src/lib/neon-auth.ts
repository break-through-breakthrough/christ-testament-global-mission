import { dbQuery, dbQueryOne, isDatabaseConfigured } from './db';
import { DESIGNATED_SUPER_ADMIN_EMAIL } from './permissions';

export interface NeonAuthIdentity {
  id: string;
  email: string;
  name?: string;
  emailVerified: boolean;
}

export function getNeonAuthBaseUrl(): string | null {
  const raw = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, '');
  return raw || null;
}

export async function findNeonAuthUserByEmail(email: string): Promise<NeonAuthIdentity | null> {
  if (!isDatabaseConfigured()) return null;
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;

  try {
    const schemaCheck = await dbQueryOne<{ exists: boolean }>(
      `select exists(
         select 1 from information_schema.tables
         where table_schema = 'neon_auth' and table_name = 'user'
       ) as exists`
    );
    if (!schemaCheck?.exists) return null;

    const row = await dbQueryOne<{
      id: string;
      email: string;
      name: string | null;
      emailVerified: boolean;
    }>(
      `select id::text as id, email, name, coalesce("emailVerified", false) as "emailVerified"
       from neon_auth."user"
       where lower(trim(email)) = $1
       limit 1`,
      [cleanEmail]
    );
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.name || undefined,
      emailVerified: Boolean(row.emailVerified),
    };
  } catch {
    return null;
  }
}

export async function signUpNeonAuth(params: {
  fullName: string;
  email: string;
  password: string;
  callbackURL?: string;
}): Promise<{ user?: NeonAuthIdentity; error?: string }> {
  const baseUrl = getNeonAuthBaseUrl();
  if (!baseUrl) return {};
  try {
    const res = await fetch(`${baseUrl}/sign-up/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: params.fullName,
        email: params.email,
        password: params.password,
        callbackURL: params.callbackURL,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { error: String(data?.message || data?.error || 'Neon Auth registration failed.') };
    }
    if (data?.user?.id) {
      return {
        user: {
          id: String(data.user.id),
          email: String(data.user.email || params.email),
          name: data.user.name ? String(data.user.name) : params.fullName,
          emailVerified: Boolean(data.user.emailVerified),
        },
      };
    }
    return {};
  } catch {
    return {};
  }
}

export async function signInNeonAuth(params: {
  email: string;
  password: string;
}): Promise<{ user?: NeonAuthIdentity; error?: string; unverified?: boolean }> {
  const baseUrl = getNeonAuthBaseUrl();
  if (!baseUrl) return {};
  try {
    const res = await fetch(`${baseUrl}/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: params.email, password: params.password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = String(data?.message || data?.error || '');
      if (msg.toLowerCase().includes('verify') || res.status === 403) {
        return { error: msg || 'Email verification is required in Neon Auth.', unverified: true };
      }
      return { error: msg || undefined };
    }
    if (!data?.user?.id) return {};
    return {
      user: {
        id: String(data.user.id),
        email: String(data.user.email || params.email),
        name: data.user.name ? String(data.user.name) : undefined,
        emailVerified: Boolean(data.user.emailVerified),
      },
    };
  } catch {
    return {};
  }
}

export async function sendNeonAuthVerificationEmail(params: {
  email: string;
  callbackURL: string;
}): Promise<boolean> {
  const baseUrl = getNeonAuthBaseUrl();
  if (!baseUrl) return false;
  try {
    const res = await fetch(`${baseUrl}/send-verification-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: params.email,
        callbackURL: params.callbackURL,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function requestNeonAuthPasswordReset(params: {
  email: string;
  redirectTo: string;
}): Promise<{ supported: boolean; ok: boolean }> {
  const baseUrl = getNeonAuthBaseUrl();
  if (!baseUrl) return { supported: false, ok: false };

  for (const endpoint of ['/request-password-reset', '/forget-password']) {
    try {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: params.email,
          redirectTo: params.redirectTo,
        }),
      });
      if (res.status !== 404) {
        return { supported: true, ok: res.ok };
      }
    } catch {
      // try next path
    }
  }
  return { supported: true, ok: false };
}

export async function completeNeonAuthPasswordReset(params: {
  token: string;
  newPassword: string;
}): Promise<{ supported: boolean; ok: boolean; error?: string }> {
  const baseUrl = getNeonAuthBaseUrl();
  if (!baseUrl) {
    return { supported: false, ok: false, error: 'Neon Auth is not configured on this deployment.' };
  }
  try {
    const res = await fetch(`${baseUrl}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: params.token,
        newPassword: params.newPassword,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        supported: true,
        ok: false,
        error: String(data?.message || data?.error || 'Reset link is invalid or expired.'),
      };
    }
    return { supported: true, ok: true };
  } catch {
    return { supported: true, ok: false, error: 'Unable to reach Neon Auth password reset service.' };
  }
}

export async function reconcileDesignatedSuperAdmin(params: {
  userId: string;
  email: string;
  neonAuthUserId?: string | null;
  emailVerified: boolean;
}): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  if (params.email.trim().toLowerCase() !== DESIGNATED_SUPER_ADMIN_EMAIL) return false;
  if (!params.emailVerified) return false;

  const updated = await dbQueryOne<{ id: string }>(
    `update public.user_profiles
     set role = 'super_admin',
         is_protected = true,
         email_verified = true,
         neon_auth_user_id = coalesce($1, neon_auth_user_id),
         position_title = 'Permanent Super Administrator',
         updated_at = now()
     where id = $2
       and lower(trim(email)) = $3
     returning id`,
    [params.neonAuthUserId || null, params.userId, DESIGNATED_SUPER_ADMIN_EMAIL]
  );

  if (updated) {
    await dbQuery(
      `insert into public.audit_logs (actor_id, actor_email, actor_role, action, target_table, target_id, details)
       values ($1, $2, 'super_admin', 'DESIGNATED_SUPER_ADMIN_VERIFIED', 'user_profiles', $1, $3::jsonb)`,
      [
        params.userId,
        DESIGNATED_SUPER_ADMIN_EMAIL,
        JSON.stringify({ neonAuthUserId: params.neonAuthUserId || null }),
      ]
    );
  }
  return Boolean(updated);
}
