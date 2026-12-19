'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Search } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { usePortal } from '@/components/PortalContext';
import { ROLE_LABELS } from '@/lib/permissions';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import { AuthDialog } from '@/components/AuthDialog';
import { PasswordInput } from '@/components/PasswordInput';
import { PushNotificationsPanel } from '@/components/PushNotificationsPanel';

export default function ProfileNotesPage() {
  const { user, notes, refresh, signOut, dbConfigured } = usePortal();
  const [authOpen, setAuthOpen] = useState(false);
  const [redirectTo, setRedirectTo] = useState<string | undefined>(undefined);

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('redirect');
    if (r && r.startsWith('/')) {
      setRedirectTo(r);
      if (!user) setAuthOpen(true);
    }
  }, [user]);

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [notificationsEnabled, setNotificationsEnabled] = useState(user?.notifications_enabled ?? true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [profileMsg, setProfileMsg] = useState('');

  const [noteSearch, setNoteSearch] = useState('');
  const [noteDraft, setNoteDraft] = useState({ title: '', scripture_reference: '', category: 'Bible Study', content: '' });
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    const res = await fetch('/api/public/engage', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'profile',
        full_name: fullName || user?.full_name,
        notifications_enabled: notificationsEnabled,
      }),
    });
    if (res.ok) {
      await refresh();
      setProfileMsg('Profile settings saved.');
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const up = await uploadFileToMediaStorage(file, 'avatars');
    if (up.ok) {
      await fetch('/api/public/engage', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'profile', avatar_url: up.url }),
      });
      await refresh();
      setProfileMsg('Profile photograph updated.');
    } else {
      setProfileMsg(up.error);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    if (!dbConfigured) return;
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setProfileMsg('New password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setProfileMsg('New password and Confirm New Password do not match.');
      return;
    }
    const res = await fetch('/api/auth/login', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword: confirmNewPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setProfileMsg(data.error || 'Could not update password.');
    } else {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setProfileMsg('Password updated securely.');
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingNoteId) {
      await fetch('/api/public/engage', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'note', id: editingNoteId, ...noteDraft }),
      });
      setEditingNoteId(null);
    } else {
      await fetch('/api/public/engage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'note', ...noteDraft }),
      });
    }
    setNoteDraft({ title: '', scripture_reference: '', category: 'Bible Study', content: '' });
    await refresh();
  };

  const filteredNotes = notes.filter((n) => {
    const q = noteSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      (n.scripture_reference || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10">
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Account & Profile' },
          ]}
          backHref="/"
          backLabel="Home"
        />
        {!user ? (
          <div className="ctgm-surface border rounded p-8 max-w-lg mx-auto text-center space-y-4">
            <h1 className="font-serif-editorial text-3xl font-semibold">Profile & Private My Notes</h1>
            <p className="text-sm ctgm-muted">
              Sign in or register an account to manage your profile settings and private Bible & sermon study notes.
            </p>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Sign In or Register
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Profile Column */}
            <div className="space-y-6">
              <div id="account" className="ctgm-surface border rounded p-6 space-y-4">
                <div className="flex items-center gap-4">
                  {user.avatar_url ? (
                    <img src={optimizeCloudinaryUrl(user.avatar_url, { width: 240 })} alt={user.full_name} className="w-16 h-16 rounded object-cover border" />
                  ) : (
                    <div className="w-16 h-16 rounded ctgm-surface-alt border flex items-center justify-center font-serif-editorial text-2xl font-semibold">
                      {user.full_name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h1 className="font-serif-editorial text-2xl font-semibold">{user.full_name}</h1>
                    <div className="text-xs ctgm-muted">{user.email}</div>
                    <div className="text-[11px] font-semibold uppercase mt-0.5" style={{ color: 'var(--ctgm-secondary)' }}>
                      {ROLE_LABELS[user.role]}
                    </div>
                  </div>
                </div>

                <label className="inline-block px-3 py-1.5 rounded border ctgm-surface-alt text-xs font-semibold cursor-pointer">
                  Upload Profile Photo
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarUpload} className="hidden" />
                </label>

                {profileMsg && <div className="p-2.5 rounded border ctgm-surface-alt text-xs">{profileMsg}</div>}

                <form id="settings" onSubmit={handleSaveProfile} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Full Name</label>
                    <input
                      type="text"
                      value={fullName || user.full_name}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notificationsEnabled}
                      onChange={(e) => setNotificationsEnabled(e.target.checked)}
                    />
                    Receive ministry notifications
                  </label>
                  <button type="submit" className="w-full py-2 rounded ctgm-btn-primary text-xs font-semibold cursor-pointer">
                    Save Profile
                  </button>
                </form>

                <form onSubmit={handlePasswordChange} className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--ctgm-border)' }}>
                  <div className="text-xs font-semibold">Change Password</div>
                  <PasswordInput
                    id="profile-current-password"
                    label="Current Password"
                    toggleLabel="current password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                  />
                  <PasswordInput
                    id="profile-new-password"
                    label="New Password"
                    toggleLabel="new password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 chars, letters & numbers"
                    className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                  />
                  <PasswordInput
                    id="profile-confirm-password"
                    label="Confirm New Password"
                    toggleLabel="confirm new password"
                    required
                    minLength={8}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                  />
                  {confirmNewPassword.length > 0 && newPassword !== confirmNewPassword && (
                    <p className="text-[11px] text-red-700">Passwords do not match.</p>
                  )}
                  <button type="submit" className="w-full py-2 rounded border ctgm-surface text-xs font-semibold cursor-pointer">
                    Update Password
                  </button>
                </form>

                <button
                  type="button"
                  onClick={signOut}
                  className="w-full py-2 rounded border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                >
                  Sign Out
                </button>
              </div>

              <div id="notifications">
                <PushNotificationsPanel />
              </div>
            </div>

            {/* Private My Notes Column */}
            <div id="notes" className="lg:col-span-2 space-y-6">
              <form onSubmit={handleSaveNote} className="ctgm-surface border rounded p-6 space-y-3">
                <h2 className="font-serif-editorial text-2xl font-semibold">
                  {editingNoteId ? 'Edit Study Note' : 'My Private Notes'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Note Title"
                    value={noteDraft.title}
                    onChange={(e) => setNoteDraft({ ...noteDraft, title: e.target.value })}
                    className="sm:col-span-2 px-3 py-2 rounded border ctgm-surface text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Scripture Ref (e.g. Rom 8:1)"
                    value={noteDraft.scripture_reference}
                    onChange={(e) => setNoteDraft({ ...noteDraft, scripture_reference: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface text-xs"
                  />
                </div>
                <textarea
                  rows={5}
                  required
                  placeholder="Write private Bible notes, sermon points, or personal reflections..."
                  value={noteDraft.content}
                  onChange={(e) => setNoteDraft({ ...noteDraft, content: e.target.value })}
                  className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                />
                <div className="flex gap-2">
                  <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> {editingNoteId ? 'Update Note' : 'Save Private Note'}
                  </button>
                  {editingNoteId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(null);
                        setNoteDraft({ title: '', scripture_reference: '', category: 'Bible Study', content: '' });
                      }}
                      className="px-4 py-2 rounded border ctgm-surface text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="ctgm-surface border rounded p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="font-serif-editorial text-xl font-semibold">Saved Notes ({notes.length})</h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 ctgm-muted" />
                    <input
                      type="text"
                      value={noteSearch}
                      onChange={(e) => setNoteSearch(e.target.value)}
                      placeholder="Search my notes..."
                      className="w-full pl-8 pr-3 py-1.5 rounded border ctgm-surface text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {filteredNotes.map((n) => (
                    <div key={n.id} className="ctgm-surface-alt border rounded p-4 space-y-2 text-xs">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="font-semibold text-sm">{n.title}</div>
                          <div className="ctgm-muted font-mono-data">
                            {n.scripture_reference || n.category} · Updated {new Date(n.updated_at).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(n.id);
                              setNoteDraft({
                                title: n.title,
                                scripture_reference: n.scripture_reference || '',
                                category: n.category,
                                content: n.content,
                              });
                            }}
                            className="underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/public/engage?noteId=${n.id}`, { method: 'DELETE' });
                              await refresh();
                            }}
                            className="text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="whitespace-pre-line leading-relaxed">{n.content}</p>
                    </div>
                  ))}
                  {filteredNotes.length === 0 && (
                    <p className="text-xs ctgm-muted text-center py-4">No saved notes match your search.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} redirectTo={redirectTo} />
      <SiteFooter />
    </div>
  );
}
