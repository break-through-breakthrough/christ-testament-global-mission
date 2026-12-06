'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { ROLE_LABELS, hasPermission, canRectifyExisting } from '@/lib/permissions';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import type { AuditLogItem, RoleName, UserProfile } from '@/lib/types';

export function StudioMinistryModeration({
  section,
  onSaved,
}: {
  section: 'leaders' | 'projects' | 'moderation' | 'users';
  onSaved: (msg: string) => void;
}) {
  const {
    leaders,
    projects,
    updates,
    prayerRequests,
    comments,
    user,
    refresh,
  } = usePortal();
  const canRectify = canRectifyExisting(user);

  // Leaders (Add, Edit & Bulk Register)
  const emptyLeader = {
    full_name: '',
    official_position: '',
    hierarchy_rank: 1,
    department: '',
    photo_url: '',
    biography: '',
    responsibilities: '',
    ministry_experience: '',
    approved_public_contact: '',
    is_active: true,
  };
  const [leaderForm, setLeaderForm] = useState(emptyLeader);
  const [editingLeaderId, setEditingLeaderId] = useState<string | null>(null);
  const [bulkLeaderRows, setBulkLeaderRows] = useState([
    { full_name: '', official_position: '', department: 'General Ministry', hierarchy_rank: 10, approved_public_contact: '' },
    { full_name: '', official_position: '', department: 'General Ministry', hierarchy_rank: 11, approved_public_contact: '' },
  ]);
  const [savingBulkLeaders, setSavingBulkLeaders] = useState(false);

  // Projects
  const emptyProject = {
    name: '',
    description: '',
    location: '',
    objectives: '',
    project_leader: '',
    budget_kes: '',
    start_date: '',
    expected_completion_date: '',
    photos: [] as string[],
    status: 'active',
  };
  const [prjForm, setPrjForm] = useState(emptyProject);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);

  // Updates
  const [updForm, setUpdForm] = useState({
    title: '',
    category: 'Ministry announcement',
    body: '',
    status: 'published',
    publish_at: new Date().toISOString().slice(0, 16),
    author_name: user?.full_name || '',
  });

  // Users & Audit Logs
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  useEffect(() => {
    if (section === 'users' && hasPermission(user, 'users.manage')) {
      fetch('/api/admin/users', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          setUsersList(d.users || []);
          setAuditLogs(d.auditLogs || []);
        });
    }
  }, [section, user]);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const uploadTo = async (
    file: File,
    bucket: 'avatars' | 'media-gallery' | 'event-posters' | 'logos' | 'receipts',
    onUrl: (u: string) => void
  ) => {
    setUploadingPhoto(true);
    try {
      const res = await uploadFileToMediaStorage(file, bucket);
      if (res.ok) {
        onUrl(res.url);
        onSaved('Photo uploaded to Cloudinary.');
      } else {
        onSaved(`Error: ${res.error}`);
      }
    } finally {
      setUploadingPhoto(false);
    }
  };

  const reportError = async (res: Response, fallback: string) => {
    const d = await res.json().catch(() => ({}));
    onSaved(`Error: ${d.error || fallback}`);
  };

  if (section === 'leaders') {
    const saveBulkLeaders = async (e: React.FormEvent) => {
      e.preventDefault();
      const valid = bulkLeaderRows.filter((r) => r.full_name.trim() && r.official_position.trim());
      if (valid.length === 0) {
        onSaved('Error: Enter at least one leader full name and position.');
        return;
      }
      setSavingBulkLeaders(true);
      try {
        const res = await fetch('/api/admin/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: 'leaders', rows: valid }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          onSaved(`Error: ${d.error || 'Bulk registration failed.'}`);
        } else {
          setBulkLeaderRows([
            { full_name: '', official_position: '', department: 'General Ministry', hierarchy_rank: leaders.length + valid.length + 1, approved_public_contact: '' },
          ]);
          await refresh();
          onSaved(`${d.inserted} leaders registered at once.`);
        }
      } finally {
        setSavingBulkLeaders(false);
      }
    };

    return (
      <div className="space-y-6 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const method = editingLeaderId ? 'PATCH' : 'POST';
              const res = await fetch('/api/admin/resource', {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  table: 'leaders',
                  id: editingLeaderId,
                  payload: { ...leaderForm, hierarchy_rank: Number(leaderForm.hierarchy_rank) },
                }),
              });
              if (res.ok) {
                setLeaderForm(emptyLeader);
                setEditingLeaderId(null);
                await refresh();
                onSaved(editingLeaderId ? 'Leader record updated.' : 'Leader added to hierarchy.');
              } else {
                await reportError(res, 'Could not save leader.');
              }
            }}
            className="ctgm-surface border rounded p-6 space-y-3 h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-editorial text-2xl font-semibold">
                {editingLeaderId ? 'Edit Leader Profile' : 'Add Leader to Hierarchy'}
              </h2>
              {editingLeaderId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLeaderId(null);
                    setLeaderForm(emptyLeader);
                  }}
                  className="underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="text" required placeholder="Full Name" value={leaderForm.full_name} onChange={(e) => setLeaderForm({ ...leaderForm, full_name: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="text" required placeholder="Official Position" value={leaderForm.official_position} onChange={(e) => setLeaderForm({ ...leaderForm, official_position: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="text" required placeholder="Department / Ministry Group" value={leaderForm.department} onChange={(e) => setLeaderForm({ ...leaderForm, department: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="number" min={1} placeholder="Hierarchy Rank (1 = Top)" value={leaderForm.hierarchy_rank} onChange={(e) => setLeaderForm({ ...leaderForm, hierarchy_rank: Number(e.target.value) })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />{' '}
                {uploadingPhoto ? 'Uploading Photo...' : leaderForm.photo_url ? 'Replace Portrait Photo' : 'Upload Portrait Photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) uploadTo(f, 'avatars', (url) => setLeaderForm((prev) => ({ ...prev, photo_url: url })));
                  }}
                  className="hidden"
                />
              </label>
              {leaderForm.photo_url && (
                <img src={leaderForm.photo_url} alt="Leader portrait preview" className="w-10 h-10 rounded-full object-cover border" />
              )}
            </div>
            <textarea rows={2} placeholder="Biography" value={leaderForm.biography} onChange={(e) => setLeaderForm({ ...leaderForm, biography: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Responsibilities" value={leaderForm.responsibilities} onChange={(e) => setLeaderForm({ ...leaderForm, responsibilities: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Ministry Experience" value={leaderForm.ministry_experience} onChange={(e) => setLeaderForm({ ...leaderForm, ministry_experience: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Optional Approved Public Contact (Email/Office)" value={leaderForm.approved_public_contact} onChange={(e) => setLeaderForm({ ...leaderForm, approved_public_contact: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <button type="submit" disabled={uploadingPhoto} className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
              {editingLeaderId ? 'Save Leader Changes' : 'Add Leader'}
            </button>
          </form>

          <div className="ctgm-surface border rounded p-6 space-y-2.5 max-h-[620px] overflow-y-auto">
            <h3 className="font-serif-editorial text-xl font-semibold">Leadership Hierarchy ({leaders.length})</h3>
            {leaders.map((l) => (
              <div key={l.id} className="ctgm-surface-alt border rounded p-3 flex justify-between items-center gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {l.photo_url ? (
                    <img src={l.photo_url} alt={l.full_name} className="w-10 h-10 rounded-full object-cover border shrink-0" />
                  ) : (
                    <div className="w-10 h-10 rounded-full ctgm-surface border flex items-center justify-center font-semibold shrink-0">
                      {l.full_name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold truncate">#{l.hierarchy_rank} · {l.full_name}</div>
                    <div className="ctgm-muted truncate">{l.official_position} · {l.department}</div>
                  </div>
                </div>
                {canRectify && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLeaderId(l.id);
                        setLeaderForm({
                          full_name: l.full_name,
                          official_position: l.official_position,
                          hierarchy_rank: l.hierarchy_rank,
                          department: l.department,
                          photo_url: l.photo_url || '',
                          biography: l.biography || '',
                          responsibilities: l.responsibilities || '',
                          ministry_experience: l.ministry_experience || '',
                          approved_public_contact: l.approved_public_contact || '',
                          is_active: l.is_active,
                        });
                      }}
                      className="underline font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/resource?table=leaders&id=${l.id}`, { method: 'DELETE' });
                        if (res.ok) {
                          await refresh();
                          onSaved('Leader removed.');
                        } else {
                          await reportError(res, 'Could not remove leader.');
                        }
                      }}
                      className="text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Bulk Register Multiple Leaders */}
        <form onSubmit={saveBulkLeaders} className="ctgm-surface border rounded p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-serif-editorial text-xl font-semibold">Bulk Register Multiple Leaders</h3>
              <p className="ctgm-muted">Add several leaders at once in one batch without entering them one by one.</p>
            </div>
            <button
              type="button"
              onClick={() =>
                setBulkLeaderRows((prev) => [
                  ...prev,
                  {
                    full_name: '',
                    official_position: '',
                    department: 'General Ministry',
                    hierarchy_rank: (prev[prev.length - 1]?.hierarchy_rank || 10) + 1,
                    approved_public_contact: '',
                  },
                ])
              }
              className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Another Row
            </button>
          </div>

          <div className="space-y-2">
            {bulkLeaderRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Full Name"
                  value={row.full_name}
                  onChange={(e) => {
                    const next = [...bulkLeaderRows];
                    next[idx] = { ...next[idx], full_name: e.target.value };
                    setBulkLeaderRows(next);
                  }}
                  className="sm:col-span-3 px-2.5 py-2 rounded border ctgm-surface"
                />
                <input
                  type="text"
                  placeholder="Official Position"
                  value={row.official_position}
                  onChange={(e) => {
                    const next = [...bulkLeaderRows];
                    next[idx] = { ...next[idx], official_position: e.target.value };
                    setBulkLeaderRows(next);
                  }}
                  className="sm:col-span-3 px-2.5 py-2 rounded border ctgm-surface"
                />
                <input
                  type="text"
                  placeholder="Department / Group"
                  value={row.department}
                  onChange={(e) => {
                    const next = [...bulkLeaderRows];
                    next[idx] = { ...next[idx], department: e.target.value };
                    setBulkLeaderRows(next);
                  }}
                  className="sm:col-span-2 px-2.5 py-2 rounded border ctgm-surface"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Rank"
                  value={row.hierarchy_rank}
                  onChange={(e) => {
                    const next = [...bulkLeaderRows];
                    next[idx] = { ...next[idx], hierarchy_rank: Number(e.target.value) };
                    setBulkLeaderRows(next);
                  }}
                  className="sm:col-span-1 px-2.5 py-2 rounded border ctgm-surface font-mono-data"
                />
                <input
                  type="text"
                  placeholder="Public Contact (Optional)"
                  value={row.approved_public_contact}
                  onChange={(e) => {
                    const next = [...bulkLeaderRows];
                    next[idx] = { ...next[idx], approved_public_contact: e.target.value };
                    setBulkLeaderRows(next);
                  }}
                  className="sm:col-span-2 px-2.5 py-2 rounded border ctgm-surface"
                />
                <button
                  type="button"
                  onClick={() => setBulkLeaderRows((prev) => prev.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 text-red-600 p-2 cursor-pointer"
                  title="Remove row"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <button type="submit" disabled={savingBulkLeaders} className="px-5 py-2.5 rounded ctgm-btn-accent font-semibold cursor-pointer disabled:opacity-60">
            {savingBulkLeaders ? 'Saving Leaders...' : `Register ${bulkLeaderRows.filter((r) => r.full_name.trim()).length || ''} Leaders Now`}
          </button>
        </form>
      </div>
    );
  }

  if (section === 'projects') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const method = editingProjectId ? 'PATCH' : 'POST';
            const res = await fetch('/api/admin/resource', {
              method,
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                table: 'projects',
                id: editingProjectId,
                payload: {
                  ...prjForm,
                  budget_kes: Number(prjForm.budget_kes || 0),
                  start_date: prjForm.start_date || null,
                  expected_completion_date: prjForm.expected_completion_date || null,
                },
              }),
            });
            if (res.ok) {
              setPrjForm(emptyProject);
              setEditingProjectId(null);
              await refresh();
              onSaved(editingProjectId ? 'Project updated.' : 'Project created.');
            } else {
              await reportError(res, 'Could not save project.');
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-3 h-fit"
        >
          <div className="flex justify-between items-center">
            <h2 className="font-serif-editorial text-2xl font-semibold">
              {editingProjectId ? 'Edit Ministry Project' : 'Create Ministry Project'}
            </h2>
            {editingProjectId && (
              <button
                type="button"
                onClick={() => {
                  setEditingProjectId(null);
                  setPrjForm(emptyProject);
                }}
                className="underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <input type="text" required placeholder="Project Name" value={prjForm.name} onChange={(e) => setPrjForm({ ...prjForm, name: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="text" placeholder="Location" value={prjForm.location} onChange={(e) => setPrjForm({ ...prjForm, location: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Project Leader" value={prjForm.project_leader} onChange={(e) => setPrjForm({ ...prjForm, project_leader: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="number" required placeholder="Budget (KES — Leaders Only)" value={prjForm.budget_kes} onChange={(e) => setPrjForm({ ...prjForm, budget_kes: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <select value={prjForm.status} onChange={(e) => setPrjForm({ ...prjForm, status: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
              <option value="planned">Planned</option><option value="active">Active</option><option value="completed">Completed</option>
            </select>
            <input type="date" value={prjForm.start_date} onChange={(e) => setPrjForm({ ...prjForm, start_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <input type="date" value={prjForm.expected_completion_date} onChange={(e) => setPrjForm({ ...prjForm, expected_completion_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
          </div>
          <input type="text" placeholder="Project Objectives" value={prjForm.objectives} onChange={(e) => setPrjForm({ ...prjForm, objectives: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <textarea rows={2} placeholder="Description & Public Impact" value={prjForm.description} onChange={(e) => setPrjForm({ ...prjForm, description: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> {uploadingPhoto ? 'Uploading...' : `Add Project Photo (${prjForm.photos.length})`}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) uploadTo(f, 'media-gallery', (url) => setPrjForm((prev) => ({ ...prev, photos: [...prev.photos, url] })));
                }}
                className="hidden"
              />
            </label>
          </div>
          <button type="submit" disabled={uploadingPhoto} className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
            {editingProjectId ? 'Save Project Changes' : 'Save Project'}
          </button>
        </form>

        <div className="ctgm-surface border rounded p-6 space-y-2.5">
          <h3 className="font-serif-editorial text-xl font-semibold">Projects ({projects.length})</h3>
          {projects.map((p) => (
            <div key={p.id} className="ctgm-surface-alt border rounded p-3 flex justify-between items-center gap-2">
              <div>
                <div className="font-semibold">{p.name}</div>
                <div className="ctgm-muted font-mono-data">{p.location} · Budget KES {Number(p.budget_kes || 0).toLocaleString()}</div>
              </div>
              {canRectify && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProjectId(p.id);
                      setPrjForm({
                        name: p.name,
                        description: p.description || '',
                        location: p.location || '',
                        objectives: p.objectives || '',
                        project_leader: p.project_leader || '',
                        budget_kes: String(p.budget_kes || ''),
                        start_date: p.start_date || '',
                        expected_completion_date: p.expected_completion_date || '',
                        photos: p.photos || [],
                        status: p.status,
                      });
                    }}
                    className="underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`/api/admin/resource?table=projects&id=${p.id}`, { method: 'DELETE' });
                      if (res.ok) {
                        await refresh();
                        onSaved('Project deleted.');
                      } else {
                        await reportError(res, 'Could not delete project.');
                      }
                    }}
                    className="text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'moderation') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'updates', payload: updForm }),
            });
            if (res.ok) {
              setUpdForm({ ...updForm, title: '', body: '' });
              await refresh();
              onSaved('Ministry update saved.');
            } else {
              await reportError(res, 'Could not save ministry update.');
            }
          }}
          className="ctgm-surface border rounded p-5 space-y-2.5"
        >
          <h3 className="font-serif-editorial text-xl font-semibold">Updates & Notices ({updates.length})</h3>
          <input type="text" required placeholder="Headline" value={updForm.title} onChange={(e) => setUpdForm({ ...updForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <select value={updForm.category} onChange={(e) => setUpdForm({ ...updForm, category: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface">
            <option>Ministry announcement</option><option>Conference</option><option>Evangelism</option><option>Project progress</option><option>Department update</option><option>Prayer announcement</option><option>Important notice</option>
          </select>
          <select value={updForm.status} onChange={(e) => setUpdForm({ ...updForm, status: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface">
            <option value="published">Published</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="archived">Archived</option>
          </select>
          <textarea rows={3} required placeholder="Announcement content..." value={updForm.body} onChange={(e) => setUpdForm({ ...updForm, body: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="w-full py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">Save Update</button>
        </form>

        <div className="ctgm-surface border rounded p-5 space-y-2.5">
          <h3 className="font-serif-editorial text-xl font-semibold">Prayer Care Desk ({prayerRequests.length})</h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {prayerRequests.map((pr) => (
              <div key={pr.id} className="ctgm-surface-alt border rounded p-3 space-y-1.5">
                <div className="font-semibold">{pr.submitter_name || 'Confidential'} · {pr.category}</div>
                <p className="ctgm-muted">{pr.request_text}</p>
                {canRectify && (
                  <div className="flex gap-2">
                    <select
                      value={pr.status}
                      onChange={async (e) => {
                        const res = await fetch('/api/admin/resource', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ table: 'prayer_requests', id: pr.id, payload: { status: e.target.value } }),
                        });
                        if (res.ok) await refresh();
                        else await reportError(res, 'Could not update prayer status.');
                      }}
                      className="px-2 py-1 rounded border ctgm-surface"
                    >
                      <option value="received">Received</option>
                      <option value="praying">Praying</option>
                      <option value="answered">Answered</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/resource?table=prayer_requests&id=${pr.id}`, { method: 'DELETE' });
                        if (res.ok) await refresh();
                        else await reportError(res, 'Could not delete prayer request.');
                      }}
                      className="text-red-600 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="ctgm-surface border rounded p-5 space-y-2.5">
          <h3 className="font-serif-editorial text-xl font-semibold">Comment Moderation ({comments.length})</h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {comments.map((c) => (
              <div key={c.id} className="ctgm-surface-alt border rounded p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-semibold">{c.author_name}</span>
                  <span className="uppercase font-mono-data">{c.status}</span>
                </div>
                <p className="ctgm-muted">{c.body}</p>
                {canRectify && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch('/api/admin/resource', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ table: 'comments', id: c.id, payload: { status: 'approved' } }),
                        });
                        if (res.ok) {
                          await refresh();
                          onSaved('Comment approved.');
                        } else {
                          await reportError(res, 'Could not approve comment.');
                        }
                      }}
                      className="px-2 py-1 rounded ctgm-btn-primary cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/resource?table=comments&id=${c.id}`, { method: 'DELETE' });
                        if (res.ok) {
                          await refresh();
                          onSaved('Comment deleted.');
                        } else {
                          await reportError(res, 'Could not delete comment.');
                        }
                      }}
                      className="px-2 py-1 rounded border border-red-300 text-red-700 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // USER MANAGEMENT & AUDIT LOGS
  if (!hasPermission(user, 'users.manage')) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted">
        User role management and audit logs are restricted to Super Administrators and Administrators.
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      <div className="ctgm-surface border rounded p-6 space-y-3">
        <div>
          <h2 className="font-serif-editorial text-2xl font-semibold">User Management & Role Permissions</h2>
          <p className="ctgm-muted text-[11px] mt-1">
            By default, leaders can key in new records without altering existing data. Enable &ldquo;Can Rectify&rdquo; only for leaders permitted to edit or delete existing website records.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Can Rectify (Edit/Delete)</th>
                <th className="py-2 pr-3">Active</th>
              </tr>
            </thead>
            <tbody>
              {usersList.map((u) => {
                const isManagerRole = u.role === 'super_administrator' || u.role === 'administrator';
                const hasRectify = isManagerRole || (u.custom_permissions || []).includes('records.rectify');
                return (
                <tr key={u.id} className="border-b last:border-0" style={{ borderColor: 'var(--ctgm-border)' }}>
                  <td className="py-2 pr-3 font-semibold">{u.full_name}</td>
                  <td className="py-2 pr-3">{u.email}</td>
                  <td className="py-2 pr-3">
                    <select
                      value={u.role}
                      onChange={async (e) => {
                        const newRole = e.target.value as RoleName;
                        const res = await fetch('/api/admin/users', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ userId: u.id, role: newRole }),
                        });
                        if (res.ok) {
                          setUsersList((prev) => prev.map((row) => (row.id === u.id ? { ...row, role: newRole } : row)));
                          onSaved('User role updated & audited.');
                        } else {
                          await reportError(res, 'Could not update role.');
                        }
                      }}
                      className="px-2 py-1 rounded border ctgm-surface"
                    >
                      {(Object.keys(ROLE_LABELS) as RoleName[]).map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={isManagerRole}
                        checked={hasRectify}
                        onChange={async (e) => {
                          const current = u.custom_permissions || [];
                          const next = e.target.checked
                            ? Array.from(new Set([...current, 'records.rectify']))
                            : current.filter((p) => p !== 'records.rectify');
                          const res = await fetch('/api/admin/users', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ userId: u.id, custom_permissions: next }),
                          });
                          if (res.ok) {
                            setUsersList((prev) => prev.map((row) => (row.id === u.id ? { ...row, custom_permissions: next } : row)));
                            onSaved(`Rectify permission ${e.target.checked ? 'granted' : 'revoked'} for ${u.full_name}.`);
                          } else {
                            await reportError(res, 'Could not update rectify permission.');
                          }
                        }}
                      />
                      <span className="text-[11px]">{isManagerRole ? 'Full Manager' : hasRectify ? 'Permitted' : 'Add-Only'}</span>
                    </label>
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      type="checkbox"
                      checked={u.is_active}
                      onChange={async (e) => {
                        const checked = e.target.checked;
                        const res = await fetch('/api/admin/users', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ userId: u.id, is_active: checked }),
                        });
                        if (res.ok) {
                          setUsersList((prev) => prev.map((row) => (row.id === u.id ? { ...row, is_active: checked } : row)));
                          onSaved('User status updated.');
                        } else {
                          await reportError(res, 'Could not update status.');
                        }
                      }}
                    />
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ctgm-surface border rounded p-6 space-y-3">
        <h3 className="font-serif-editorial text-xl font-semibold">Administrative Audit Logs ({auditLogs.length})</h3>
        <div className="divide-y max-h-72 overflow-y-auto font-mono-data" style={{ borderColor: 'var(--ctgm-border)' }}>
          {auditLogs.map((log) => (
            <div key={log.id} className="py-2 flex flex-wrap justify-between gap-2">
              <span>{log.action} · {log.actor_email || 'System'} ({log.actor_role || 'system'})</span>
              <span className="ctgm-muted">{new Date(log.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
