'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, RotateCcw, Search, ShieldAlert, UserCheck, Users } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import {
  DEFAULT_ROLE_PERMISSIONS,
  DESIGNATED_SUPER_ADMIN_EMAIL,
  RESTRICTED_TEMPORARY_PERMISSIONS,
  ROLE_LABELS,
  hasPermission,
  isAdminRole,
  isManagerRole,
  isSuperAdminAccount,
  isSuperAdminRole,
} from '@/lib/permissions';
import type { AuditLogItem, RoleName, UserProfile } from '@/lib/types';

interface RecentLoginRow {
  id: string;
  full_name: string;
  email: string;
  role: RoleName;
  last_login_at: string;
  login_count: number;
}

const ASSIGNABLE_CUSTOM_PERMISSIONS: Array<{ id: string; label: string; restrictedOnTemp?: boolean }> = [
  { id: 'events.manage', label: 'Manage Events & Posters' },
  { id: 'attendance.manage', label: 'Record Daily Attendance' },
  { id: 'scriptures.manage', label: 'Manage Daily Scriptures' },
  { id: 'sermons.manage', label: 'Publish Sermons & Teachings' },
  { id: 'media.manage', label: 'Manage Sermons, Photos & Albums' },
  { id: 'updates.manage', label: 'Post Updates & Push Notifications' },
  { id: 'comments.moderate', label: 'Moderate Comments' },
  { id: 'prayers.view', label: 'View Prayer Requests' },
  { id: 'leaders.manage', label: 'Manage Leadership Directory' },
  { id: 'projects.manage', label: 'Manage Ministry Projects' },
  { id: 'impact.manage', label: 'Manage Souls Saved & Baptisms' },
  { id: 'records.rectify', label: 'Rectify (Edit / Delete) Records' },
  { id: 'finance.manage', label: 'Financial Records (Permanent Only)', restrictedOnTemp: true },
  { id: 'mpesa.manage', label: 'M-Pesa Settings (Permanent Only)', restrictedOnTemp: true },
  { id: 'minutes.manage', label: "Leaders' Minutes (Permanent Only)", restrictedOnTemp: true },
];

export function StudioUsersManager({ onSaved }: { onSaved: (msg: string) => void }) {
  const { user } = usePortal();
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [recentLogins, setRecentLogins] = useState<RecentLoginRow[]>([]);
  const [stats, setStats] = useState({
    totalMembers: 0,
    loggedInMembers: 0,
    neverLoggedInMembers: 0,
    temporaryRoleCount: 0,
  });

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'logged_in' | 'never_logged_in' | 'temporary'>('all');

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editRole, setEditRole] = useState<RoleName>('viewer');
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [editDepartment, setEditDepartment] = useState('');
  const [isTempMode, setIsTempMode] = useState(false);
  const [tempStartAt, setTempStartAt] = useState('');
  const [tempExpiresAt, setTempExpiresAt] = useState('');
  const [confirmSuperAdmin, setConfirmSuperAdmin] = useState(false);
  const [saving, setSaving] = useState(false);

  const actorIsSuperAdmin = isSuperAdminAccount(user);
  const actorIsManagerOnly = isManagerRole(user?.role) || user?.id === 'manager-quick-pin';

  const loadUsers = useCallback(async () => {
    if (!hasPermission(user, 'users.manage')) return;
    const res = await fetch('/api/admin/users', { cache: 'no-store' });
    const data = await res.json();
    if (res.ok) {
      setUsersList(data.users || []);
      setAuditLogs(data.auditLogs || []);
      setRecentLogins(data.recentLogins || []);
      if (data.stats) setStats(data.stats);
    }
  }, [user]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return usersList.filter((u) => {
      if (filter === 'logged_in' && !u.last_login_at) return false;
      if (filter === 'never_logged_in' && u.last_login_at) return false;
      if (filter === 'temporary' && !u.role_temp_expires_at) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    });
  }, [usersList, search, filter]);

  if (!hasPermission(user, 'users.manage')) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">
        Member login reports, role assignments, and audit logs are restricted to authorized Managers and Administrators.
      </div>
    );
  }

  const openEditor = (target: UserProfile) => {
    setEditingUser(target);
    setEditRole(target.role);
    setEditPerms(target.custom_permissions || []);
    setEditDepartment(target.department || '');
    setConfirmSuperAdmin(false);
    const hasTemp = Boolean(target.role_temp_expires_at);
    setIsTempMode(hasTemp || actorIsManagerOnly);
    const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const defaultExpLocal = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setTempStartAt(
      target.role_temp_start_at
        ? new Date(new Date(target.role_temp_start_at).getTime() - new Date().getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)
        : nowLocal
    );
    setTempExpiresAt(
      target.role_temp_expires_at
        ? new Date(new Date(target.role_temp_expires_at).getTime() - new Date().getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16)
        : defaultExpLocal
    );
  };

  const handleSaveRoleModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    try {
      const payload = {
        userId: editingUser.id,
        action: 'assign_role',
        role: editRole,
        department: editDepartment || null,
        custom_permissions: isTempMode
          ? editPerms.filter((p) => !RESTRICTED_TEMPORARY_PERMISSIONS.has(p))
          : editPerms,
        isTemporary: isTempMode,
        confirmSuperAdminAppointment: isSuperAdminRole(editRole) ? confirmSuperAdmin : false,
        tempStartAt: isTempMode && tempStartAt ? new Date(tempStartAt).toISOString() : undefined,
        tempExpiresAt: isTempMode && tempExpiresAt ? new Date(tempExpiresAt).toISOString() : undefined,
      };
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update role assignment.');
      setEditingUser(null);
      onSaved(
        isTempMode
          ? `Temporary leadership access assigned to ${editingUser.full_name}.`
          : `Role updated for ${editingUser.full_name}.`
      );
      await loadUsers();
    } catch (err) {
      onSaved(`Error: ${err instanceof Error ? err.message : 'Update failed.'}`);
    } finally {
      setSaving(false);
    }
  };

  const restoreOriginalRole = async (target: UserProfile) => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: target.id, action: 'restore_role' }),
    });
    const data = await res.json();
    if (res.ok) {
      onSaved(
        `${target.full_name} restored to original role (${ROLE_LABELS[data.user?.role as RoleName] || 'Member'}).`
      );
      await loadUsers();
    } else {
      onSaved(`Error: ${data.error || 'Could not restore role.'}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Login & Role Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ctgm-surface border rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-2xl font-serif-editorial font-semibold">{stats.totalMembers}</span>
            <Users className="w-4 h-4 ctgm-muted" />
          </div>
          <div className="text-xs ctgm-muted mt-1">Total Registered Accounts</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-2xl font-serif-editorial font-semibold">{stats.loggedInMembers}</span>
            <UserCheck className="w-4 h-4" style={{ color: 'var(--ctgm-secondary)' }} />
          </div>
          <div className="text-xs ctgm-muted mt-1">Logged In At Least Once</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-2xl font-serif-editorial font-semibold">{stats.neverLoggedInMembers}</span>
            <ShieldAlert className="w-4 h-4 ctgm-muted" />
          </div>
          <div className="text-xs ctgm-muted mt-1">Registered, Never Logged In</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="flex items-center justify-between">
            <span className="text-2xl font-serif-editorial font-semibold">{stats.temporaryRoleCount}</span>
            <Clock className="w-4 h-4" style={{ color: 'var(--ctgm-secondary)' }} />
          </div>
          <div className="text-xs ctgm-muted mt-1">Active Temporary Roles</div>
        </div>
      </div>

      {/* Registered Members Table */}
      <div className="ctgm-surface border rounded p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold">
              Registered Members, Logins &amp; Role Management ({filteredUsers.length})
            </h3>
            <p className="text-xs ctgm-muted">
              Promote members permanently or temporarily, inspect login history, and revoke or restore roles anytime.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 ctgm-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, role..."
                className="pl-8 pr-3 py-1.5 rounded border ctgm-surface text-xs"
              />
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'all' | 'logged_in' | 'never_logged_in' | 'temporary')}
              className="px-3 py-1.5 rounded border ctgm-surface text-xs"
            >
              <option value="all">All Accounts</option>
              <option value="logged_in">Logged In</option>
              <option value="never_logged_in">Never Logged In</option>
              <option value="temporary">Temporary Roles Active</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                <th className="py-2 pr-3">Member &amp; Email</th>
                <th className="py-2 pr-3">Role &amp; Assignment</th>
                <th className="py-2 pr-3">Registered &amp; Last Login</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--ctgm-border)' }}>
              {filteredUsers.map((u) => {
                const isDesignatedOwner = u.email.trim().toLowerCase() === DESIGNATED_SUPER_ADMIN_EMAIL;
                const targetIsSuper = isSuperAdminRole(u.role) || isDesignatedOwner || Boolean(u.is_protected);
                const isProtectedFromActor =
                  isDesignatedOwner ||
                  (targetIsSuper && !actorIsSuperAdmin) ||
                  (actorIsManagerOnly && (isAdminRole(u.role) || u.role === 'manager'));
                const isSelf = u.id === user?.id;
                const hasTemp = Boolean(u.role_temp_expires_at);
                return (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">{u.full_name}</div>
                      <div className="font-mono-data text-[11px] ctgm-muted">{u.email}</div>
                      {isDesignatedOwner && (
                        <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-semibold">
                          Permanent Designated Super Admin
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">{ROLE_LABELS[u.role] || u.role}</div>
                      {hasTemp ? (
                        <div className="text-[11px] text-amber-700 mt-0.5">
                          Temporary until {new Date(u.role_temp_expires_at!).toLocaleString()}
                          {u.previous_role ? ` (from ${ROLE_LABELS[u.previous_role]})` : ''}
                        </div>
                      ) : (
                        <div className="text-[11px] ctgm-muted">{u.department || 'Standard access'}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-[11px]">
                      <div>Joined: {new Date(u.created_at).toLocaleDateString()}</div>
                      <div className="ctgm-muted">
                        Last login:{' '}
                        {u.last_login_at
                          ? `${new Date(u.last_login_at).toLocaleString()} (${u.login_count || 1}×)`
                          : 'Never logged in yet'}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={isProtectedFromActor || isSelf}
                          checked={u.is_active}
                          onChange={async (e) => {
                            const checked = e.target.checked;
                            const res = await fetch('/api/admin/users', {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ userId: u.id, is_active: checked }),
                            });
                            if (res.ok) {
                              onSaved(`Account status updated for ${u.full_name}.`);
                              await loadUsers();
                            } else {
                              const d = await res.json().catch(() => ({}));
                              onSaved(`Error: ${d.error || 'Could not update status.'}`);
                            }
                          }}
                        />
                        <span>{u.is_active ? 'Active' : 'Disabled'}</span>
                      </label>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={isProtectedFromActor}
                          onClick={() => openEditor(u)}
                          className="px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                        >
                          {isProtectedFromActor ? 'Protected' : 'Manage Role'}
                        </button>
                        {hasTemp && (
                          <button
                            type="button"
                            onClick={() => restoreOriginalRole(u)}
                            className="px-2.5 py-1 rounded border border-amber-400 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore Original
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Temporary Promotion Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRoleModal}
            className="ctgm-surface border rounded-lg max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-serif-editorial text-xl font-semibold">
                  Role Assignment: {editingUser.full_name}
                </h4>
                <p className="text-xs ctgm-muted">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-2.5 py-1 rounded border text-xs cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Target Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as RoleName)}
                  className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                >
                  {(Object.keys(ROLE_LABELS) as RoleName[])
                    .filter((r) => {
                      if (r === 'super_administrator') return false;
                      if (isTempMode && isSuperAdminRole(r)) return false;
                      if (r === 'super_admin' || r === 'administrator' || r === 'manager') {
                        return actorIsSuperAdmin;
                      }
                      return true;
                    })
                    .map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Department / Portfolio</label>
                <input
                  type="text"
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  placeholder="Optional assignment note"
                  className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                />
              </div>
            </div>

            <div className="p-3 rounded border ctgm-surface-alt space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTempMode}
                  onChange={(e) => setIsTempMode(e.target.checked)}
                />
                <span>Make this a Temporary Leadership Assignment (with automatic expiry)</span>
              </label>

              {isTempMode && (
                <>
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
                    <strong>Security Safeguard:</strong> Temporary leadership assignments automatically exclude Financial
                    Records, M-Pesa Treasury, Project Finances, Leaders&apos; Minutes, and User Administration, and
                    revert automatically back to the member&apos;s original role ({ROLE_LABELS[editingUser.previous_role || editingUser.role]}) upon expiry.
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">Start Date &amp; Time</label>
                      <input
                        type="datetime-local"
                        value={tempStartAt}
                        onChange={(e) => setTempStartAt(e.target.value)}
                        className="w-full px-3 py-1.5 rounded border ctgm-surface text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Expiry Date &amp; Time</label>
                      <input
                        type="datetime-local"
                        required={isTempMode}
                        value={tempExpiresAt}
                        onChange={(e) => setTempExpiresAt(e.target.value)}
                        className="w-full px-3 py-1.5 rounded border ctgm-surface text-xs"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold">Custom Granular Permissions (in addition to {ROLE_LABELS[editRole]})</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-2 border rounded ctgm-surface-alt">
                {ASSIGNABLE_CUSTOM_PERMISSIONS.map((perm) => {
                  const disabledByTemp = isTempMode && Boolean(perm.restrictedOnTemp);
                  const includedInRole = (DEFAULT_ROLE_PERMISSIONS[editRole] || []).includes(perm.id);
                  return (
                    <label
                      key={perm.id}
                      className={`flex items-center gap-2 text-[11px] ${disabledByTemp ? 'opacity-40' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        disabled={disabledByTemp}
                        checked={editPerms.includes(perm.id) || (includedInRole && !disabledByTemp)}
                        onChange={(e) => {
                          if (includedInRole) return;
                          setEditPerms((prev) =>
                            e.target.checked ? Array.from(new Set([...prev, perm.id])) : prev.filter((p) => p !== perm.id)
                          );
                        }}
                      />
                      <span>{perm.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {isSuperAdminRole(editRole) && (
              <label className="flex items-start gap-2 p-3 rounded border border-red-300 bg-red-50 text-red-900 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmSuperAdmin}
                  onChange={(e) => setConfirmSuperAdmin(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong>Confirm Super Administrator Appointment:</strong> I explicitly confirm granting full platform
                  governance, security controls, and administrator management to {editingUser.email}.
                </span>
              </label>
            )}

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              {editingUser.role_temp_expires_at ? (
                <button
                  type="button"
                  onClick={async () => {
                    await restoreOriginalRole(editingUser);
                    setEditingUser(null);
                  }}
                  className="px-4 py-2 rounded border border-amber-400 text-amber-800 text-xs font-semibold cursor-pointer"
                >
                  Revoke &amp; Restore Original Role Now
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded ctgm-btn-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : isTempMode ? 'Assign Temporary Role' : 'Save Role Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Recent Member Logins */}
      <div className="ctgm-surface border rounded p-6 space-y-3">
        <h3 className="font-serif-editorial text-xl font-semibold">Recent Member Login Activity</h3>
        {recentLogins.length === 0 ? (
          <p className="text-xs ctgm-muted">No login events recorded yet.</p>
        ) : (
          <div className="divide-y text-xs max-h-56 overflow-y-auto" style={{ borderColor: 'var(--ctgm-border)' }}>
            {recentLogins.map((r) => (
              <div key={r.id} className="py-2 flex flex-wrap justify-between gap-2">
                <span>
                  <strong>{r.full_name}</strong> ({r.email}) · {ROLE_LABELS[r.role] || r.role}
                </span>
                <span className="ctgm-muted font-mono-data">
                  {new Date(r.last_login_at).toLocaleString()} ({r.login_count} logins)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Logs */}
      <div className="ctgm-surface border rounded p-6 space-y-3">
        <h3 className="font-serif-editorial text-xl font-semibold">Administrative Audit Logs ({auditLogs.length})</h3>
        <div className="divide-y max-h-72 overflow-y-auto font-mono-data text-xs" style={{ borderColor: 'var(--ctgm-border)' }}>
          {auditLogs.map((log) => (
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
