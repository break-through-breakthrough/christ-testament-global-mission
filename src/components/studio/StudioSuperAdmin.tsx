'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, KeyRound, Users, Activity, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { ROLE_LABELS, isSuperAdminRole } from '@/lib/permissions';
import type { AuditLogItem, RoleName, UserProfile } from '@/lib/types';

interface SuperAdminPayload {
  superAdmin: UserProfile;
  designatedAccount: {
    email: string;
    registered: boolean;
    role: string | null;
    emailVerified: boolean;
    neonAuthId: string | null;
    isProtected: boolean;
  };
  stats: {
    totalMembers: number;
    loggedInMembers: number;
    neverLoggedInMembers: number;
    temporaryRoleCount: number;
    adminsCount: number;
    managersCount: number;
  };
  staffRoster: Array<{
    id: string;
    full_name: string;
    email: string;
    role: RoleName;
    department: string | null;
    is_active: boolean;
    is_protected: boolean;
    email_verified: boolean;
    neon_auth_user_id: string | null;
    last_login_at: string | null;
    login_count: number;
  }>;
  recentLogins: Array<{
    id: string;
    full_name: string;
    email: string;
    role: RoleName;
    last_login_at: string;
    login_count: number;
  }>;
  auditLogs: AuditLogItem[];
  integrations: {
    neonDatabase: boolean;
    neonAuth: boolean;
    cloudinary: boolean;
    webPushVapid: boolean;
    mpesaDaraja: boolean;
    lastSecurityUpdate: string | null;
  };
}

export function StudioSuperAdmin({
  onSaved,
  onNavigateTab,
}: {
  onSaved: (msg: string) => void;
  onNavigateTab: (tab: 'org' | 'users' | 'security' | 'notifications' | 'finance' | 'reports') => void;
}) {
  const [data, setData] = useState<SuperAdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [targetUserId, setTargetUserId] = useState('');
  const [targetRole, setTargetRole] = useState<RoleName>('administrator');
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmationPhrase, setConfirmationPhrase] = useState('');
  const [allMembers, setAllMembers] = useState<Array<{ id: string; full_name: string; email: string; role: RoleName }>>([]);
  const [submitting, setSubmitting] = useState(false);

  const loadConsole = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [saRes, usersRes] = await Promise.all([
        fetch('/api/admin/super-admin', { cache: 'no-store' }),
        fetch('/api/admin/users', { cache: 'no-store' }),
      ]);
      const saJson = await saRes.json();
      if (!saRes.ok) throw new Error(saJson.error || 'Super Administrator access required.');
      setData(saJson);
      if (usersRes.ok) {
        const uJson = await usersRes.json();
        setAllMembers(uJson.users || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Super Administrator dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConsole();
  }, [loadConsole]);

  const handleAppointRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/super-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'appoint_role_confirmed',
          targetUserId,
          role: targetRole,
          currentPassword,
          confirmationPhrase,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Role appointment failed.');
      setCurrentPassword('');
      setConfirmationPhrase('');
      onSaved(`Role updated cleanly to ${ROLE_LABELS[targetRole] || targetRole}.`);
      await loadConsole();
    } catch (err) {
      onSaved(`Error: ${err instanceof Error ? err.message : 'Appointment failed.'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const syncDesignated = async () => {
    const res = await fetch('/api/admin/super-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_designated_mapping' }),
    });
    const json = await res.json();
    if (res.ok) {
      onSaved(json.message);
      await loadConsole();
    } else {
      onSaved(`Error: ${json.error}`);
    }
  };

  const sweepExpiredTemp = async () => {
    const res = await fetch('/api/admin/super-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke_expired_temp' }),
    });
    const json = await res.json();
    if (res.ok) {
      onSaved(`Swept expired temporary assignments (${json.restoredCount} restored).`);
      await loadConsole();
    } else {
      onSaved(`Error: ${json.error}`);
    }
  };

  if (loading) {
    return <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">Loading Super Administrator Console...</div>;
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded border border-red-300 bg-red-50 text-red-900 text-xs">
        {error || 'Super Administrator authorization is required.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Super Admin Identity & Protected Account Status */}
      <div className="ctgm-surface border rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              <ShieldCheck className="w-4 h-4" /> Permanent Super Administrator Authority
            </div>
            <h2 className="font-serif-editorial text-2xl font-semibold">
              {data.superAdmin.full_name}
            </h2>
            <p className="text-xs font-mono-data ctgm-muted">
              {data.superAdmin.email} · Account ID: {data.superAdmin.id}
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 font-semibold">
                Role: {ROLE_LABELS[data.superAdmin.role]}
              </span>
              <span className="px-2 py-0.5 rounded ctgm-surface-alt border font-semibold">
                {data.superAdmin.email_verified ? 'Email Verified' : 'Local / Verification Recorded'}
              </span>
              <span className="px-2 py-0.5 rounded ctgm-surface-alt border font-semibold">
                Neon Auth ID: {data.superAdmin.neon_auth_user_id ? data.superAdmin.neon_auth_user_id : 'Mapped Locally'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={syncDesignated}
              className="px-3.5 py-2 rounded border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Verify Designated Mapping
            </button>
            <button
              type="button"
              onClick={sweepExpiredTemp}
              className="px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer"
            >
              Sweep Expired Temp Roles
            </button>
          </div>
        </div>

        {/* Designated Owner Check */}
        <div className="p-3 rounded border ctgm-surface-alt text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong>Designated Owner Account ({data.designatedAccount.email}):</strong>{' '}
            {data.designatedAccount.registered
              ? `Registered · Role=${data.designatedAccount.role} · Protected=${data.designatedAccount.isProtected ? 'Yes' : 'No'}`
              : 'Not yet registered via Neon Auth.'}
          </div>
          <span className="text-[11px] ctgm-muted">
            Protected against ordinary Administrator &amp; Manager modifications
          </span>
        </div>
      </div>

      {/* System Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{data.stats.totalMembers}</div>
          <div className="text-[11px] ctgm-muted">Registered Members</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{data.stats.loggedInMembers}</div>
          <div className="text-[11px] ctgm-muted">Members Logged In</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{data.stats.neverLoggedInMembers}</div>
          <div className="text-[11px] ctgm-muted">Never Logged In</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{data.stats.adminsCount}</div>
          <div className="text-[11px] ctgm-muted">Administrators</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{data.stats.managersCount}</div>
          <div className="text-[11px] ctgm-muted">Managers</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{data.stats.temporaryRoleCount}</div>
          <div className="text-[11px] ctgm-muted">Temp Assignments</div>
        </div>
      </div>

      {/* Quick Control Links */}
      <div className="ctgm-surface border rounded p-5 space-y-3">
        <h3 className="font-serif-editorial text-lg font-semibold">Website &amp; Governance Controls</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onNavigateTab('org')} className="px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer">
            Organization Identity
          </button>
          <button type="button" onClick={() => onNavigateTab('users')} className="px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer">
            All Members &amp; Temp Roles
          </button>
          <button type="button" onClick={() => onNavigateTab('security')} className="px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer">
            Security Codes &amp; Quick PIN
          </button>
          <button type="button" onClick={() => onNavigateTab('finance')} className="px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer">
            Finances &amp; Net Balance
          </button>
          <button type="button" onClick={() => onNavigateTab('notifications')} className="px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer">
            Mobile Push Alerts
          </button>
          <button type="button" onClick={() => onNavigateTab('reports')} className="px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer">
            Ministry Reports
          </button>
        </div>
      </div>

      {/* Appoint / Revoke Administrators, Managers, or Confirmed Super Admin */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleAppointRole} className="ctgm-surface border rounded p-6 space-y-3.5">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4" style={{ color: 'var(--ctgm-secondary)' }} />
            <h3 className="font-serif-editorial text-xl font-semibold">Appoint or Revoke Administrators &amp; Managers</h3>
          </div>
          <p className="text-xs ctgm-muted">
            Re-enter your Super Administrator password to appoint or revoke Administrators, Managers, or an
            explicitly confirmed secondary Super Administrator.
          </p>

          <div>
            <label className="block text-xs font-medium mb-1">Select Registered Account</label>
            <select
              required
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            >
              <option value="">Choose member / staff account...</option>
              {allMembers
                .filter((m) => m.email.toLowerCase() !== data.designatedAccount.email)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.email}) — {ROLE_LABELS[m.role] || m.role}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Assigned Authority Level</label>
              <select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value as RoleName)}
                className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
              >
                <option value="administrator">Administrator</option>
                <option value="manager">Manager</option>
                <option value="treasurer">Treasurer</option>
                <option value="general_secretary">General Secretary</option>
                <option value="pastor_minister">Pastor / Minister</option>
                <option value="viewer">Viewer / Ordinary Member (Revoke Admin)</option>
                <option value="super_admin">Secondary Super Administrator (Confirmed)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Your Super Admin Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Confirm password"
                className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
              />
            </div>
          </div>

          {isSuperAdminRole(targetRole) && (
            <div className="p-3 rounded border border-red-300 bg-red-50 text-red-900 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-4 h-4" /> Explicit Confirmation Required
              </div>
              <p>Type <strong>CONFIRM</strong> below to appoint another Super Administrator:</p>
              <input
                type="text"
                required
                value={confirmationPhrase}
                onChange={(e) => setConfirmationPhrase(e.target.value)}
                placeholder="Type CONFIRM"
                className="w-full px-3 py-1.5 rounded border bg-white text-xs font-mono-data"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Updating Authority...' : 'Confirm Role Appointment'}
          </button>
        </form>

        {/* System Integrations & Break-Glass Recovery Guide */}
        <div className="space-y-6">
          <div className="ctgm-surface border rounded p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4" style={{ color: 'var(--ctgm-secondary)' }} />
              <h3 className="font-serif-editorial text-xl font-semibold">Platform &amp; Database Integrations</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {[
                ['Neon PostgreSQL Database', data.integrations.neonDatabase],
                ['Neon Auth Provider', data.integrations.neonAuth],
                ['Cloudinary Media Storage', data.integrations.cloudinary],
                ['Web Push VAPID Keys', data.integrations.webPushVapid],
                ['Safaricom M-Pesa Daraja', data.integrations.mpesaDaraja],
              ].map(([label, ok]) => (
                <div key={String(label)} className="ctgm-surface-alt border rounded p-2.5 flex items-center justify-between">
                  <span>{label}</span>
                  <span className={`font-semibold inline-flex items-center gap-1 ${ok ? 'text-emerald-700' : 'text-amber-700'}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> {ok ? 'Connected' : 'Configure in Env'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="ctgm-surface border rounded p-6 space-y-2.5 text-xs">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4" style={{ color: 'var(--ctgm-secondary)' }} />
              <h3 className="font-serif-editorial text-lg font-semibold">Emergency Super Administrator Recovery Procedure</h3>
            </div>
            <ol className="list-decimal pl-4 space-y-1 ctgm-muted leading-relaxed">
              <li>
                <strong>Standard Recovery:</strong> Use <em>Reset Password</em> on Sign In to receive a verified Neon Auth recovery link at <code>christtestamentglobalmission@gmail.com</code> (redirects to <code>/reset-password</code>).
              </li>
              <li>
                <strong>Email / Account Loss Break-Glass:</strong> If access to the mailbox is lost, recover mailbox ownership with Google Account Recovery first, OR authenticate inside the Neon PostgreSQL Console to verify a secondary confirmed Super Administrator and log the incident in <code>public.audit_logs</code>. No public endpoint ever bypasses verification.
              </li>
            </ol>
          </div>
        </div>
      </div>

      {/* Staff Roster & Recent Logins */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ctgm-surface border rounded p-6 space-y-3">
          <h3 className="font-serif-editorial text-xl font-semibold">Administrators &amp; Managers ({data.staffRoster.length})</h3>
          <div className="divide-y text-xs max-h-64 overflow-y-auto" style={{ borderColor: 'var(--ctgm-border)' }}>
            {data.staffRoster.map((s) => (
              <div key={s.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{s.full_name}</div>
                  <div className="font-mono-data text-[11px] ctgm-muted">{s.email}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold">{ROLE_LABELS[s.role] || s.role}</div>
                  <div className="text-[11px] ctgm-muted">{s.login_count} logins</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ctgm-surface border rounded p-6 space-y-3">
          <h3 className="font-serif-editorial text-xl font-semibold">Recent Member Login Activity ({data.recentLogins.length})</h3>
          <div className="divide-y text-xs max-h-64 overflow-y-auto" style={{ borderColor: 'var(--ctgm-border)' }}>
            {data.recentLogins.map((r) => (
              <div key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>{r.full_name}</strong> ({r.email})
                </span>
                <span className="font-mono-data text-[11px] ctgm-muted">
                  {new Date(r.last_login_at).toLocaleString()} ({r.login_count}×)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Security & Activity Audit Trail */}
      <div className="ctgm-surface border rounded p-6 space-y-3">
        <h3 className="font-serif-editorial text-xl font-semibold">System Security &amp; Audit Logs ({data.auditLogs.length})</h3>
        <div className="divide-y max-h-72 overflow-y-auto font-mono-data text-xs" style={{ borderColor: 'var(--ctgm-border)' }}>
          {data.auditLogs.map((log) => (
            <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
              <span>
                {log.action} · {log.actor_email || 'System'} ({log.actor_role || 'system'})
              </span>
              <span className="ctgm-muted">{new Date(log.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
