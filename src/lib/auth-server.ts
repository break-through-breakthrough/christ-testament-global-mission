import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { createAdminSupabase, createServerSupabase, isServerSupabaseConfigured } from './supabase/server';
import { hasPermission } from './permissions';
import type { UserProfile } from './types';

export const QUICK_PIN_COOKIE = 'ctgm_manager_pin';
const LOCAL_SEC_FILE = path.join(process.cwd(), '.ctgm-security.local.json');

function getPinSigningSecret(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.INITIAL_LEADERSHIP_AUTH_CODE || 'ctgm-local-pin-signing-secret';
}

export function signQuickPinToken(expiresAtMs: number): string {
  const payload = `${expiresAtMs}`;
  const sig = crypto.createHmac('sha256', getPinSigningSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyQuickPinToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const exp = Number(payload);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', getPinSigningSecret()).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function getManagerPinHash(): Promise<string> {
  if (isServerSupabaseConfigured()) {
    try {
      const admin = createAdminSupabase();
      const { data } = await admin
        .from('security_settings')
        .select('manager_pin_hash')
        .eq('id', 1)
        .maybeSingle();
      if (data?.manager_pin_hash) return data.manager_pin_hash;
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
  if (isServerSupabaseConfigured()) {
    const admin = createAdminSupabase();
    await admin.from('security_settings').upsert({
      id: 1,
      leadership_code_hash:
        (await admin.from('security_settings').select('leadership_code_hash').eq('id', 1).maybeSingle()).data
          ?.leadership_code_hash || (await bcrypt.hash(process.env.INITIAL_LEADERSHIP_AUTH_CODE || 'CTGM-LEAD-2026', 12)),
      manager_pin_hash: hash,
      updated_by: updatedBy || null,
      updated_at: new Date().toISOString(),
    });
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
    return {
      id: 'manager-quick-pin',
      full_name: 'Manager Portal Session',
      email: 'frednyongesa26@gmail.com',
      role: 'administrator',
      department: 'Executive Management',
      position_title: 'Authorized Manager (Quick PIN)',
      custom_permissions: [],
      notifications_enabled: true,
      is_active: true,
      created_at: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getSessionUserProfile(): Promise<UserProfile | null> {
  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabase();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (!error && user) {
        const admin = createAdminSupabase();
        const { data: profile } = await admin
          .from('user_profiles')
          .select('*')
          .eq('id', user.id)
          .single();
        if (profile && profile.is_active) return profile as UserProfile;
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
  if (!isServerSupabaseConfigured()) return;
  try {
    const admin = createAdminSupabase();
    await admin.from('audit_logs').insert({
      actor_id: params.actor?.id && params.actor.id !== 'manager-quick-pin' ? params.actor.id : null,
      actor_email: params.actor?.email || null,
      actor_role: params.actor?.role || null,
      action: params.action,
      target_table: params.targetTable || null,
      target_id: params.targetId || null,
      details: params.details || {},
    });
  } catch {
    // Non-blocking audit log write
  }
}
