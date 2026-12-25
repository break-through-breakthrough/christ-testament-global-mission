'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, KeyRound, PauseCircle, PlayCircle, RotateCcw, Search, ShieldAlert, ShieldOff, Trash2, UserCheck, Users } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS,
  SECTION_RESPONSIBILITIES,
  hasPermission,
} from '@/lib/permissions';
import type { AuditLogItem, RoleName, UserProfile } from '@/lib/types';
import { DocumentAttachmentsPanel } from './DocumentAttachmentsPanel';

interface RecentLoginRow {
  id: string;
  full_name: string;
  email: string;
  role: RoleName;
  last_login_at: string;
  login_count: number;
}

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
  const [filter, setFilter] = useState<'all' | 'logged_in' | 'never_logged_in' | 'assigned_leaders' | 'temporary'>('all');

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserProfile | null>(null);
  const [deleteMode, setDeleteMode] = useState<'login_only' | 'remove_membership'>('login_only');
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [editRole, setEditRole] = useState<RoleName>('authorized_editor');
  const [editPerms, setEditPerms] = useState<string[]>([]);
  const [editDepartment, setEditDepartment] = useState('');
  const [isTempMode, setIsTempMode] = useState(false);
  const [tempStartAt, setTempStartAt] = useState('');
  const [tempExpiresAt, setTempExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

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
      if (
        filter === 'assigned_leaders' &&
        u.role === 'viewer' &&
        (u.custom_permissions || []).length === 0
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        String((u as UserProfile & { phone_number?: string | null }).phone_number || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
      );
    });
  }, [usersList, search, filter]);

  if (!hasPermission(user, 'users.manage')) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">
        Member login reports, section responsibility assignments, and audit logs are restricted to Managers and Administrators.
      </div>
    );
  }

  const openEditor = (target: UserProfile) => {
    setEditingUser(target);
    // Default promoted ordinary members to 'authorized_editor' (Assigned Section Leader) so ONLY chosen sections apply
    setEditRole(target.role === 'viewer' ? 'authorized_editor' : target.role);
    setEditPerms(target.custom_permissions || []);
    setEditDepartment(target.department || '');
    const hasTemp = Boolean(target.role_temp_expires_at);
    setIsTempMode(hasTemp);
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

  const toggleResponsibilityGroup = (perms: string[], checked: boolean) => {
    setEditPerms((prev) => {
      const next = new Set(prev);
      for (const p of perms) {
        if (checked) next.add(p);
        else next.delete(p);
      }
      return Array.from(next);
    });
  };

  const handleSaveRoleModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    try {
      const finalRole: RoleName =
        editPerms.length === 0 && editRole === 'authorized_editor' ? 'viewer' : editRole;
      const payload = {
        userId: editingUser.id,
        action: 'assign_sections',
        role: finalRole,
        department: editDepartment || null,
        custom_permissions: editPerms,
        isTemporary: isTempMode,
        tempStartAt: isTempMode && tempStartAt ? new Date(tempStartAt).toISOString() : undefined,
        tempExpiresAt: isTempMode && tempExpiresAt ? new Date(tempExpiresAt).toISOString() : undefined,
      };
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save section responsibilities.');
      setEditingUser(null);
      onSaved(
        finalRole === 'viewer'
          ? `${editingUser.full_name} restored to Ordinary Member.`
          : `Section responsibilities updated for ${editingUser.full_name}. They can sign in or refresh Studio to use their assigned sections.`
      );
      await loadUsers();
    } catch (err) {
      onSaved(`Error: ${err instanceof Error ? err.message : 'Update failed.'}`);
    } finally {
      setSaving(false);
    }
  };

  const revokeToMember = async (target: UserProfile) => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: target.id, action: 'revoke_all' }),
    });
    const data = await res.json();
    if (res.ok) {
      onSaved(`${target.full_name} returned to Ordinary Member (all leadership section permissions removed).`);
      await loadUsers();
    } else {
      onSaved(`Error: ${data.error || 'Could not revoke access.'}`);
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
        `${target.full_name} restored to previous role (${ROLE_LABELS[data.user?.role as RoleName] || 'Member'}).`
      );
      await loadUsers();
    } else {
      onSaved(`Error: ${data.error || 'Could not restore role.'}`);
    }
  };

  const handleAccountAction = async (target: UserProfile, action: 'suspend' | 'reactivate' | 'reset_login_access') => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: target.id, action }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      onSaved(data.message || `Account updated for ${target.full_name}.`);
      await loadUsers();
    } else {
      onSaved(`Error: ${data.error || 'Account action failed.'}`);
    }
  };

  const confirmDeleteLoginAccount = async () => {
    if (!deleteConfirmUser) return;
    const target = deleteConfirmUser;
    setDeletingAccount(true);
    try {
      const res = await fetch(
        `/api/admin/users?userId=${encodeURIComponent(target.id)}&mode=${encodeURIComponent(deleteMode)}`,
        { method: 'DELETE' }
      );
      const data = await res.json().catch(() => ({}));
      setDeleteConfirmUser(null);
      setDeleteConfirmEmail('');
      if (res.ok) {
        onSaved(
          data.message ||
            (deleteMode === 'remove_membership'
              ? `${target.full_name} removed from CTGM membership.`
              : `Email/login account deleted for ${target.email}.`)
        );
        await loadUsers();
      } else {
        onSaved(`Error: ${data.error || 'Could not complete account removal.'}`);
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const [confirmRestoreAll, setConfirmRestoreAll] = useState(false);
  const [restoringAll, setRestoringAll] = useState(false);

  const handleRestoreAllMembers = async () => {
    setRestoringAll(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore_all_members' }),
      });
      const data = await res.json().catch(() => ({}));
      setConfirmRestoreAll(false);
      if (res.ok) {
        onSaved(data.message || 'All registered member accounts restored.');
        await loadUsers();
      } else {
        onSaved(`Error: ${data.error || 'Could not restore all members.'}`);
      }
    } finally {
      setRestoringAll(false);
    }
  };

  const isSuperAdmin = user?.role === 'super_administrator';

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
          <div className="text-xs ctgm-muted mt-1">Timed / Temporary Assignments</div>
        </div>
      </div>

      {/* Search Registered Members & Assign Specific Section Responsibilities */}
      <div className="ctgm-surface border rounded p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold">
              Manage Members and Accounts ({filteredUsers.length})
            </h3>
            <p className="text-xs ctgm-muted">
              View every member, linked sign-in providers (Google, Facebook, GitHub, Apple, Email), assign section responsibilities,
              delete an email/login account so someone can register afresh, or remove a member from active CTGM membership.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 ctgm-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, phone, or ID..."
                className="pl-8 pr-3 py-1.5 rounded border ctgm-surface text-xs min-w-[220px]"
              />
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
              className="px-3 py-1.5 rounded border ctgm-surface text-xs"
            >
              <option value="all">All Registered Members</option>
              <option value="assigned_leaders">Assigned Leaders &amp; Staff</option>
              <option value="logged_in">Logged In</option>
              <option value="never_logged_in">Never Logged In</option>
              <option value="temporary">Timed Assignments Active</option>
            </select>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setConfirmRestoreAll(true)}
                className="px-3 py-1.5 rounded ctgm-btn-accent text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restore All Members
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                <th className="py-2 pr-3">Member &amp; Gmail</th>
                <th className="py-2 pr-3">Assigned Role &amp; Sections</th>
                <th className="py-2 pr-3">Registered &amp; Last Login</th>
                <th className="py-2 pr-3">Active</th>
                <th className="py-2 pr-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--ctgm-border)' }}>
              {filteredUsers.map((u) => {
                const isPrimaryProtected =
                  u.role === 'super_administrator' && user?.role !== 'super_administrator';
                const isSelf = u.id === user?.id;
                const hasTemp = Boolean(u.role_temp_expires_at);
                const assignedSections = SECTION_RESPONSIBILITIES.filter((sec) =>
                  sec.permissions.every((p) => (u.custom_permissions || []).includes(p))
                );
                const hasLeadershipAccess = u.role !== 'viewer' || (u.custom_permissions || []).length > 0;
                return (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3 space-y-1">
                      <div className="font-semibold">{u.full_name}</div>
                      <div className="font-mono-data text-[11px] ctgm-muted">{u.email}</div>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {((u as UserProfile & { connected_providers?: string[] }).connected_providers || ['email']).map((prov) => (
                          <span
                            key={prov}
                            className="px-1.5 py-0.5 rounded border ctgm-surface-alt text-[10px] uppercase font-mono-data"
                          >
                            {prov}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 space-y-1">
                      <div className="font-semibold">{ROLE_LABELS[u.role] || u.role}</div>
                      {assignedSections.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {assignedSections.map((sec) => (
                            <span
                              key={sec.key}
                              className="px-1.5 py-0.5 rounded ctgm-surface-alt border text-[10px]"
                            >
                              {sec.label}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] ctgm-muted">
                          {u.role === 'viewer' ? 'Ordinary member only' : u.department || 'Standard role permissions'}
                        </div>
                      )}
                      {hasTemp && (
                        <div className="text-[11px] text-amber-700">
                          Expires: {new Date(u.role_temp_expires_at!).toLocaleString()}
                        </div>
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
                          disabled={isPrimaryProtected || isSelf}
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
                          disabled={isPrimaryProtected}
                          onClick={() => openEditor(u)}
                          className="px-2.5 py-1 rounded ctgm-btn-primary text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                        >
                          Assign Sections
                        </button>
                        {hasLeadershipAccess && !isPrimaryProtected && !isSelf && (
                          <button
                            type="button"
                            onClick={() => (hasTemp ? restoreOriginalRole(u) : revokeToMember(u))}
                            className="px-2.5 py-1 rounded border border-red-300 text-red-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {hasTemp ? <RotateCcw className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
                            {hasTemp ? 'Restore Original' : 'Revoke to Member'}
                          </button>
                        )}
                        {!isPrimaryProtected && !isSelf && (
                          <button
                            type="button"
                            onClick={() => handleAccountAction(u, u.is_active ? 'suspend' : 'reactivate')}
                            className="px-2.5 py-1 rounded border ctgm-surface text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {u.is_active ? <PauseCircle className="w-3 h-3" /> : <PlayCircle className="w-3 h-3" />}
                            {u.is_active ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                        {isSuperAdmin && !isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAccountAction(u, 'reset_login_access')}
                              className="px-2.5 py-1 rounded border border-amber-300 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" /> Reset Login
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteMode('login_only');
                                setDeleteConfirmEmail('');
                                setDeleteConfirmUser(u);
                              }}
                              className="px-2.5 py-1 rounded border border-red-400 bg-red-50 text-red-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Delete Email/Login Account
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteMode('remove_membership');
                                setDeleteConfirmEmail('');
                                setDeleteConfirmUser(u);
                              }}
                              className="px-2.5 py-1 rounded border border-slate-400 bg-slate-100 text-slate-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ShieldOff className="w-3 h-3" /> Remove Member
                            </button>
                          </>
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

      {/* Restore All Members Confirmation Modal */}
      {confirmRestoreAll && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="ctgm-surface border rounded-lg max-w-md w-full p-6 space-y-4">
            <h4 className="font-serif-editorial text-xl font-semibold">Restore All Registered Members?</h4>
            <p className="text-xs leading-relaxed ctgm-muted">
              This will reactivate all suspended or disabled accounts, restore any soft-deleted profiles from the audit log back to their original emails, and sync any missing accounts from Neon Auth.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmRestoreAll(false)}
                className="px-4 py-2 rounded border ctgm-surface text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoringAll}
                onClick={handleRestoreAllMembers}
                className="px-4 py-2 rounded ctgm-btn-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {restoringAll ? 'Restoring...' : 'Restore All Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Login Account vs Remove Membership Confirmation Modal */}
      {deleteConfirmUser && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="ctgm-surface border-2 border-red-400 rounded-lg max-w-md w-full p-6 space-y-4">
            <h4 className="font-serif-editorial text-xl font-semibold text-red-800">
              {deleteMode === 'remove_membership'
                ? 'Remove Member from CTGM Membership?'
                : 'Delete Email / Login Account?'}
            </h4>
            <p className="text-xs leading-relaxed">
              Affected member: <strong>{deleteConfirmUser.full_name}</strong> (
              <span className="font-mono-data">{deleteConfirmUser.email}</span>).
            </p>
            {deleteMode === 'remove_membership' ? (
              <div className="p-3 rounded border border-amber-300 bg-amber-50 text-amber-900 text-xs space-y-1">
                <div>• Deactivates membership and revokes all active sessions &amp; linked sign-in providers.</div>
                <div>• Clears any previous leadership role and permissions.</div>
                <div>• Historical financial, attendance, baptism, and testimony records remain <strong>preserved</strong>.</div>
              </div>
            ) : (
              <div className="p-3 rounded border border-amber-300 bg-amber-50 text-amber-900 text-xs space-y-1">
                <div>• Deletes the authentication login and revokes all active sessions &amp; social-login links.</div>
                <div>• Frees this email address so the person can register a <strong>fresh login account</strong>.</div>
                <div>• Previous administrator/leader permissions are <strong>not</strong> restored automatically.</div>
                <div>• Existing CTGM membership and ministry records remain <strong>preserved safely</strong>.</div>
              </div>
            )}
            <div className="space-y-1 text-xs">
              <label className="block font-medium">
                Type <span className="font-mono-data font-semibold">{deleteConfirmUser.email}</span> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmEmail}
                onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                placeholder={deleteConfirmUser.email}
                className="w-full px-3 py-2 rounded border ctgm-surface font-mono-data text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmUser(null);
                  setDeleteConfirmEmail('');
                }}
                className="px-4 py-2 rounded border ctgm-surface text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  deletingAccount ||
                  deleteConfirmEmail.trim().toLowerCase() !== deleteConfirmUser.email.trim().toLowerCase()
                }
                onClick={confirmDeleteLoginAccount}
                className="px-4 py-2 rounded bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {deletingAccount
                  ? 'Processing...'
                  : deleteMode === 'remove_membership'
                  ? 'Confirm Remove Member'
                  : 'Confirm Delete Login'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section-Specific Permission Assignment Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRoleModal}
            className="ctgm-surface border rounded-lg max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-serif-editorial text-xl font-semibold">
                  Assign Section Responsibilities: {editingUser.full_name}
                </h4>
                <p className="text-xs font-mono-data ctgm-muted">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-2.5 py-1 rounded border text-xs cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-3 rounded border ctgm-surface-alt text-xs">
              Granting a specific section responsibility gives access <strong>ONLY</strong> to that checked section(s)
              when the role is <strong>Assigned Section Leader</strong>. Unchecked sections remain locked.
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider ctgm-muted">
                1. Choose Specific Website Sections This Member Can Manage
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto p-2 border rounded ctgm-surface-alt">
                {SECTION_RESPONSIBILITIES.map((sec) => {
                  const includedInRole = sec.permissions.every((p) =>
                    (DEFAULT_ROLE_PERMISSIONS[editRole] || []).includes(p) ||
                    (DEFAULT_ROLE_PERMISSIONS[editRole] || []).includes('*')
                  );
                  const isChecked =
                    includedInRole || sec.permissions.every((p) => editPerms.includes(p));
                  return (
                    <label
                      key={sec.key}
                      className={`p-2 rounded border ctgm-surface flex items-start gap-2 text-xs ${
                        includedInRole ? 'opacity-75' : 'cursor-pointer hover:opacity-90'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        disabled={includedInRole}
                        checked={isChecked}
                        onChange={(e) => toggleResponsibilityGroup(sec.permissions, e.target.checked)}
                      />
                      <div>
                        <div className="font-semibold">{sec.label}</div>
                        <div className="text-[11px] ctgm-muted">{sec.description}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <label className="flex items-center gap-2 text-xs pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editPerms.includes('records.rectify')}
                  onChange={(e) => toggleResponsibilityGroup(['records.rectify'], e.target.checked)}
                />
                <span>Allow editing &amp; deleting existing records within assigned sections</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Role Category</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as RoleName)}
                  className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                >
                  {(Object.keys(ROLE_LABELS) as RoleName[])
                    .filter((r) => !isTempMode || r !== 'super_administrator')
                    .map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Assigned Title / Department Note</label>
                <input
                  type="text"
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  placeholder="e.g. Attendance Team / Projects Coordinator"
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
                <span>Set Automatic Expiry Date (Restores to Ordinary Member / previous role automatically)</span>
              </label>

              {isTempMode && (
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
              )}
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  await revokeToMember(editingUser);
                  setEditingUser(null);
                }}
                className="px-4 py-2 rounded border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
              >
                Remove Access &amp; Restore to Ordinary Member
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded ctgm-btn-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Assigned Responsibilities'}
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

      <DocumentAttachmentsPanel
        section="administration"
        heading="Administration Audit Records & Management Documents"
        subtitle="Upload confidential audit records, governance files, and administrative documents."
        onSaved={onSaved}
      />
    </div>
  );
}
