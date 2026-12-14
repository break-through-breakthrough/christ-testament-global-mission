import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from './db';
import { OFFICIAL_MANAGER_EMAIL, hasPermission } from './permissions';
import type { RoleName, UserProfile } from './types';

export const QUICK_PIN_COOKIE = 'ctgm_manager_pin';
export const SESSION_COOKIE = 'ctgm_session';
const LOCAL_SEC_FILE = path.join(process.cwd(), '.ctgm-security.local.json');

function getSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    process.env.INITIAL_LEADERSHIP_AUTH_CODE ||
    'ctgm-local-session-signing-secret'
  );
}

export function signSessionToken(userId: string, expiresAtMs: number): string {
  const payload = `${userId}.${expiresAtMs}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): { userId: string } | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!userId || !Number.isFinite(exp) || Date.now() > exp) return null;
  const payload = `${userId}.${expStr}`;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    return { userId };
  } catch {
    return null;
  }
}

export function signQuickPinToken(expiresAtMs: number): string {
  const payload = `${expiresAtMs}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyQuickPinToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const exp = Number(payload);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function getManagerPinHash(): Promise<string> {
  if (isDatabaseConfigured()) {
    try {
      const row = await dbQueryOne<{ manager_pin_hash: string | null }>(
        `select manager_pin_hash from public.security_settings where id = 1`
      );
      if (row?.manager_pin_hash) return row.manager_pin_hash;
    } catch {
      // fall through
    }
  }

  if (fs.existsSync(LOCAL_SEC_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(LOCAL_SEC_FILE, 'utf8'));
      if (raw.manager_pin_hash) return raw.manager_pin_hash;
    } catch {
      // ignore
    }
  }

  const initialPin = process.env.MANAGER_PORTAL_PIN || '2026';
  return bcrypt.hashSync(initialPin, 10);
}

export async function saveManagerPinHash(newPin: string, updatedBy?: string | null) {
  const hash = await bcrypt.hash(newPin, 12);
  if (isDatabaseConfigured()) {
    const existing = await dbQueryOne<{ leadership_code_hash: string }>(
      `select leadership_code_hash from public.security_settings where id = 1`
    );
    const codeHash =
      existing?.leadership_code_hash ||
      (await bcrypt.hash(process.env.INITIAL_LEADERSHIP_AUTH_CODE || 'CTGM-LEAD-2026', 12));

    await dbQuery(
      `insert into public.security_settings (id, leadership_code_hash, manager_pin_hash, updated_by, updated_at)
       values (1, $1, $2, $3, now())
       on conflict (id) do update set
         manager_pin_hash = excluded.manager_pin_hash,
         updated_by = excluded.updated_by,
         updated_at = now()`,
      [codeHash, hash, updatedBy || null]
    );
    return;
  }

  let existing: Record<string, string> = {};
  if (fs.existsSync(LOCAL_SEC_FILE)) {
    try {
      existing = JSON.parse(fs.readFileSync(LOCAL_SEC_FILE, 'utf8'));
    } catch {
      existing = {};
    }
  }
  fs.writeFileSync(
    LOCAL_SEC_FILE,
    JSON.stringify({ ...existing, manager_pin_hash: hash, updated_at: new Date().toISOString() }, null, 2),
    'utf8'
  );
}

export async function getQuickPinManagerProfile(): Promise<UserProfile | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(QUICK_PIN_COOKIE)?.value;
    if (!verifyQuickPinToken(token)) return null;

    let linkedProfile: (UserProfile & Record<string, unknown>) | null = null;
    if (isDatabaseConfigured()) {
      try {
        linkedProfile = await dbQueryOne<UserProfile & Record<string, unknown>>(
          `select id, full_name, email, avatar_url, role, department, position_title,
                  custom_permissions, notifications_enabled, notification_preferences, is_active,
                  neon_auth_user_id, created_at
           from public.user_profiles
           where lower(trim(email)) = $1 and is_active = true
           limit 1`,
          [OFFICIAL_MANAGER_EMAIL]
        );
      } catch {
        linkedProfile = null;
      }
    }

    const effectiveRole: RoleName =
      linkedProfile && (linkedProfile.role === 'super_administrator' || linkedProfile.role === 'administrator')
        ? linkedProfile.role
        : 'manager';

    return {
      id: linkedProfile?.id || 'manager-quick-pin',
      full_name: linkedProfile?.full_name || 'CTGM Official Manager',
      email: OFFICIAL_MANAGER_EMAIL,
      avatar_url: linkedProfile?.avatar_url || null,
      role: effectiveRole,
      department: linkedProfile?.department || 'Executive Management',
      position_title: `Authorized Manager (${OFFICIAL_MANAGER_EMAIL})`,
      custom_permissions: linkedProfile?.custom_permissions || [],
      notifications_enabled: linkedProfile?.notifications_enabled ?? true,
      is_active: true,
      neon_auth_user_id: linkedProfile?.neon_auth_user_id || null,
      created_at: linkedProfile?.created_at || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getSessionUserProfile(): Promise<UserProfile | null> {
  if (isDatabaseConfigured()) {
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get(SESSION_COOKIE)?.value;
      const verified = verifySessionToken(token);
      if (verified?.userId) {
        let profile: (UserProfile & Record<string, unknown>) | null = null;
        try {
          profile = await dbQueryOne<UserProfile & Record<string, unknown>>(
            `select id, full_name, email, avatar_url, role, department, position_title,
                    custom_permissions, notifications_enabled, notification_preferences, is_active,
                    last_login_at, login_count, previous_role, previous_custom_permissions,
                    role_temp_start_at, role_temp_expires_at, neon_auth_user_id, created_at
             from public.user_profiles
             where id = $1 and is_active = true`,
            [verified.userId]
          );
        } catch {
          // Fallback query if an optional column migration hasn't completed yet
          profile = await dbQueryOne<UserProfile & Record<string, unknown>>(
            `select id, full_name, email, avatar_url, role, department, position_title,
                    custom_permissions, notifications_enabled, is_active, created_at
             from public.user_profiles
             where id = $1 and is_active = true`,
            [verified.userId]
          );
        }
        if (profile) {
          if (profile.role_temp_expires_at) {
            const expMs = new Date(profile.role_temp_expires_at).getTime();
            if (Number.isFinite(expMs) && expMs <= Date.now()) {
              const restoreRole = profile.previous_role || 'viewer';
              const restoreCustom = Array.isArray(profile.previous_custom_permissions)
                ? profile.previous_custom_permissions
                : [];
              await dbQuery(
                `update public.user_profiles
                 set role = $1,
                     custom_permissions = $2::jsonb,
                     previous_role = null,
                     previous_custom_permissions = null,
                     role_temp_start_at = null,
                     role_temp_expires_at = null,
                     updated_at = now()
                 where id = $3`,
                [restoreRole, JSON.stringify(restoreCustom), profile.id]
              );
              await dbQuery(
                `insert into public.audit_logs (actor_id, actor_email, actor_role, action, target_table, target_id, details)
                 values ($1, $2, 'system', 'TEMPORARY_ROLE_AUTO_EXPIRED', 'user_profiles', $3, $4::jsonb)`,
                [
                  profile.id,
                  profile.email,
                  profile.id,
                  JSON.stringify({ expiredRole: profile.role, restoredRole: restoreRole }),
                ]
              );
              profile.role = restoreRole;
              profile.custom_permissions = restoreCustom;
              profile.previous_role = null;
              profile.previous_custom_permissions = null;
              profile.role_temp_start_at = null;
              profile.role_temp_expires_at = null;
            }
          }
          return profile;
        }
      }
    } catch {
      // fall through to Quick PIN check
    }
  }

  return getQuickPinManagerProfile();
}

export function getActorUuid(profile: UserProfile | null | undefined): string | null {
  if (!profile?.id || profile.id === 'manager-quick-pin') return null;
  return profile.id;
}

export async function requirePermission(permission: string): Promise<
  | { ok: true; profile: UserProfile }
  | { ok: false; status: number; error: string }
> {
  const profile = await getSessionUserProfile();
  if (!profile) {
    return { ok: false, status: 401, error: 'Authentication required. Please sign in.' };
  }
  if (!hasPermission(profile, permission)) {
    return {
      ok: false,
      status: 403,
      error: `Insufficient permissions (${permission}) for role ${profile.role}.`,
    };
  }
  return { ok: true, profile };
}

export async function writeAuditLog(params: {
  actor?: UserProfile | null;
  action: string;
  targetTable?: string;
  targetId?: string;
  details?: Record<string, unknown>;
}) {
  if (!isDatabaseConfigured()) return;
  try {
    await dbQuery(
      `insert into public.audit_logs (actor_id, actor_email, actor_role, action, target_table, target_id, details)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        getActorUuid(params.actor),
        params.actor?.email || null,
        params.actor?.role || null,
        params.action,
        params.targetTable || null,
        params.targetId || null,
        JSON.stringify(params.details || {}),
      ]
    );
  } catch {
    // Non-blocking audit log write
  }
}
