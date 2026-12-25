'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { hasPermission, canRectifyExisting } from '@/lib/permissions';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import { StudioUsersManager } from './StudioUsersManager';
import { DocumentAttachmentsPanel } from './DocumentAttachmentsPanel';
import { uploadMediaDirectToCloudinary } from '@/lib/upload-client';
import { getCloudinaryVideoThumbnailUrl } from '@/lib/cloudinary-url';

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
    visibility: 'published' as 'published' | 'leaders_only' | 'unpublished',
  };
  const [prjForm, setPrjForm] = useState(emptyProject);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);

  // Updates / Daily Posts
  const emptyUpdate = {
    title: '',
    category: 'Daily Post',
    body: '',
    status: 'published',
    publish_at: new Date().toISOString().slice(0, 16),
    author_name: user?.full_name || '',
    media_mode: 'text' as 'text' | 'photo' | 'video' | 'gallery',
    photos: [] as string[],
    video_url: '',
    thumbnail_url: '',
    bible_reference: '',
    allow_comments: true,
  };
  const [updForm, setUpdForm] = useState(emptyUpdate);
  const [editingUpdateId, setEditingUpdateId] = useState<string | null>(null);
  const [updUploadPct, setUpdUploadPct] = useState<number | null>(null);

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
                <img src={optimizeCloudinaryUrl(leaderForm.photo_url, { width: 200 })} alt="Leader portrait preview" className="w-10 h-10 rounded-full object-cover border" />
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
                    <img src={optimizeCloudinaryUrl(l.photo_url, { width: 200 })} alt={l.full_name} className="w-10 h-10 rounded-full object-cover border shrink-0" />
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

        <DocumentAttachmentsPanel
          section="leaders"
          heading="Leadership Appointment Letters & Role Documents (Confidential)"
          subtitle="Upload appointment letters, ordination certificates, and role documents."
          onSaved={onSaved}
        />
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
            <select value={prjForm.visibility} onChange={(e) => setPrjForm({ ...prjForm, visibility: e.target.value as 'published' | 'leaders_only' | 'unpublished' })} className="px-3 py-2 rounded border ctgm-surface sm:col-span-2">
              <option value="published">Visibility: Public (Everyone Can View Project Details)</option>
              <option value="leaders_only">Visibility: Leaders Only</option>
              <option value="unpublished">Visibility: Unpublished (Hidden from Public &amp; Members)</option>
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
                <div className="font-semibold">
                  {p.name}{' '}
                  <span className="ml-1 px-1.5 py-0.5 rounded border text-[10px]">
                    {p.visibility || 'published'}
                  </span>
                </div>
                <div className="ctgm-muted font-mono-data">{p.location} · Status: {p.status}</div>
              </div>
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
                      visibility: (p.visibility || 'published') as 'published' | 'leaders_only' | 'unpublished',
                    });
                  }}
                  className="underline cursor-pointer"
                >
                  Edit
                </button>
                {canRectify && (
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
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-2">
          <DocumentAttachmentsPanel
            section="projects"
            recordId={editingProjectId}
            heading="Project Proposals, Plans, Budgets & Completion Reports"
            subtitle="Attach project proposals, engineering plans, budgets, and progress/completion reports."
            onSaved={onSaved}
          />
        </div>
      </div>
    );
  }

  if (section === 'moderation') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const method = editingUpdateId ? 'PATCH' : 'POST';
              const res = await fetch('/api/admin/resource', {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ table: 'updates', id: editingUpdateId, payload: updForm }),
              });
              if (res.ok) {
                setUpdForm(emptyUpdate);
                setEditingUpdateId(null);
                await refresh();
                onSaved(editingUpdateId ? 'Daily post updated.' : 'Daily post saved.');
              } else {
                await reportError(res, 'Could not save daily post.');
              }
            }}
            className="ctgm-surface border rounded p-5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif-editorial text-xl font-semibold">
                {editingUpdateId ? 'Edit Daily Post / Update' : `Daily Posts & Updates (${updates.length})`}
              </h3>
              {editingUpdateId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingUpdateId(null);
                    setUpdForm(emptyUpdate);
                  }}
                  className="underline cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
            <input type="text" required placeholder="Post Headline / Title" value={updForm.title} onChange={(e) => setUpdForm({ ...updForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select value={updForm.category} onChange={(e) => setUpdForm({ ...updForm, category: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
                <option>Daily Post</option><option>Ministry announcement</option><option>Conference</option><option>Evangelism</option><option>Project progress</option><option>Department update</option><option>Prayer announcement</option><option>Important notice</option>
              </select>
              <select value={updForm.status} onChange={(e) => setUpdForm({ ...updForm, status: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
                <option value="published">Published</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="archived">Archived</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Bible Verse Ref (optional, e.g. Psalm 23:1)"
                value={updForm.bible_reference}
                onChange={(e) => setUpdForm({ ...updForm, bible_reference: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface"
              />
              <input
                type="datetime-local"
                value={updForm.publish_at}
                onChange={(e) => setUpdForm({ ...updForm, publish_at: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface font-mono-data"
              />
            </div>
            <textarea rows={3} required placeholder="Written message or description..." value={updForm.body} onChange={(e) => setUpdForm({ ...updForm, body: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />

            <div className="ctgm-surface-alt border rounded p-3 space-y-2.5">
              <div className="font-semibold">Media Attachment</div>
              <select
                value={updForm.media_mode}
                onChange={(e) => setUpdForm({ ...updForm, media_mode: e.target.value as typeof updForm.media_mode })}
                className="w-full px-3 py-1.5 rounded border ctgm-surface"
              >
                <option value="text">Text Only</option>
                <option value="photo">Single Photo (JPG, PNG, WebP)</option>
                <option value="gallery">Photo Gallery (Multiple Photos)</option>
                <option value="video">Short Video (MP4, MOV, WebM)</option>
              </select>

              {(updForm.media_mode === 'photo' || updForm.media_mode === 'gallery') && (
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {updUploadPct !== null
                      ? `Uploading (${updUploadPct}%)...`
                      : updForm.media_mode === 'photo'
                      ? 'Upload / Replace Photo'
                      : `Add Photos (${updForm.photos.length})`}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple={updForm.media_mode === 'gallery'}
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        e.target.value = '';
                        if (files.length === 0) return;
                        setUpdUploadPct(0);
                        const urls: string[] = [];
                        for (const f of files) {
                          const up = await uploadMediaDirectToCloudinary(f, 'daily-posts', (p) => setUpdUploadPct(p));
                          if (up.ok) urls.push(up.url);
                          else onSaved(`Error: ${up.error}`);
                        }
                        setUpdUploadPct(null);
                        if (urls.length > 0) {
                          setUpdForm((prev) => ({
                            ...prev,
                            photos: updForm.media_mode === 'photo' ? [urls[0]] : [...prev.photos, ...urls],
                            thumbnail_url: prev.thumbnail_url || urls[0],
                          }));
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {updForm.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {updForm.photos.map((url, i) => (
                        <div key={url + i} className="relative">
                          <img src={optimizeCloudinaryUrl(url, { width: 200 })} alt="" className="w-16 h-16 object-cover rounded border" />
                          <button
                            type="button"
                            onClick={() =>
                              setUpdForm((prev) => ({
                                ...prev,
                                photos: prev.photos.filter((_, idx) => idx !== i),
                              }))
                            }
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white text-[10px] cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {updForm.media_mode === 'video' && (
                <div className="space-y-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {updUploadPct !== null
                      ? `Uploading Video (${updUploadPct}%)...`
                      : updForm.video_url
                      ? 'Replace Short Video'
                      : 'Upload Short Video (MP4, MOV, WebM)'}
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        setUpdUploadPct(0);
                        const up = await uploadMediaDirectToCloudinary(f, 'daily-posts', (p) => setUpdUploadPct(p));
                        setUpdUploadPct(null);
                        if (up.ok) {
                          setUpdForm((prev) => ({
                            ...prev,
                            video_url: up.url,
                            thumbnail_url: getCloudinaryVideoThumbnailUrl(up.url),
                          }));
                        } else {
                          onSaved(`Error: ${up.error}`);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {updForm.video_url && (
                    <div className="space-y-1">
                      <video src={updForm.video_url} poster={updForm.thumbnail_url || undefined} controls className="w-full h-36 rounded bg-black" />
                      <button
                        type="button"
                        onClick={() => setUpdForm((prev) => ({ ...prev, video_url: '', thumbnail_url: '' }))}
                        className="text-red-700 underline cursor-pointer"
                      >
                        Remove Video
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={updForm.allow_comments}
                onChange={(e) => setUpdForm({ ...updForm, allow_comments: e.target.checked })}
              />
              <span>Allow member comments &amp; reactions</span>
            </label>

            <button type="submit" disabled={updUploadPct !== null} className="w-full py-2 rounded ctgm-btn-primary font-semibold cursor-pointer disabled:opacity-50">
              {editingUpdateId ? 'Save Daily Post Changes' : 'Publish / Save Daily Post'}
            </button>
          </form>

          {updates.length > 0 && (
            <div className="ctgm-surface border rounded p-4 space-y-2 max-h-72 overflow-y-auto">
              <div className="font-semibold">Recent Updates ({updates.length})</div>
              {updates.slice(0, 20).map((u) => (
                <div key={u.id} className="ctgm-surface-alt border rounded p-2.5 flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{u.title}</div>
                    <div className="ctgm-muted font-mono-data">{u.category} · {u.status}</div>
                  </div>
                  {canRectify && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUpdateId(u.id);
                          setUpdForm({
                            title: u.title,
                            category: u.category,
                            body: u.body,
                            status: u.status,
                            publish_at: (u.publish_at || new Date().toISOString()).slice(0, 16),
                            author_name: u.author_name || user?.full_name || '',
                            media_mode: u.media_mode || 'text',
                            photos: Array.isArray(u.photos) ? u.photos : [],
                            video_url: u.video_url || '',
                            thumbnail_url: u.thumbnail_url || '',
                            bible_reference: u.bible_reference || '',
                            allow_comments: u.allow_comments !== false,
                          });
                        }}
                        className="underline font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/admin/resource?table=updates&id=${u.id}`, { method: 'DELETE' });
                          if (res.ok) {
                            await refresh();
                            onSaved('Update removed.');
                          } else {
                            await reportError(res, 'Could not remove update.');
                          }
                        }}
                        className="text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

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

  // USER MANAGEMENT, LOGIN STATISTICS & AUDIT LOGS
  return <StudioUsersManager onSaved={onSaved} />;
}
