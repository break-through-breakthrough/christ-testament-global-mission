'use client';

import React, { useEffect, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { ROLE_LABELS, hasPermission, canRectifyExisting } from '@/lib/permissions';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import type { AuditLogItem, RoleName, UserProfile } from '@/lib/types';

export function StudioMinistryModeration({
  section,
  onSaved,
}: {
  section: 'leaders' | 'worship' | 'projects' | 'media' | 'moderation' | 'users';
  onSaved: (msg: string) => void;
}) {
  const {
    leaders,
    departments,
    worshipMembers,
    worshipSongs,
    projects,
    sermons,
    media,
    updates,
    prayerRequests,
    comments,
    user,
    refresh,
  } = usePortal();
  const canRectify = canRectifyExisting(user);

  // Leaders
  const [leaderForm, setLeaderForm] = useState({
    full_name: '',
    official_position: '',
    hierarchy_rank: 1,
    department: '',
    photo_url: '',
    biography: '',
    responsibilities: '',
    ministry_experience: '',
    approved_public_contact: '',
  });

  // Departments & Worship
  const [deptForm, setDeptForm] = useState({ name: '', leader_name: '', description: '', rehearsal_schedule: '', worship_schedule: '' });
  const [memberForm, setMemberForm] = useState({ full_name: '', role_instrument: '', voice_section: '' });
  const [songForm, setSongForm] = useState({ title: '', musical_key: '', tempo: '', lead_minister: '', scheduled_date: '', notes: '' });

  // Projects
  const [prjForm, setPrjForm] = useState({
    name: '',
    description: '',
    location: '',
    objectives: '',
    project_leader: '',
    budget_kes: '',
    start_date: '',
    expected_completion_date: '',
    status: 'active',
  });

  // Sermons & Media
  const [serForm, setSerForm] = useState({
    title: '',
    preacher: '',
    sermon_date: new Date().toISOString().slice(0, 10),
    bible_reference: '',
    description: '',
    youtube_url: '',
    facebook_url: '',
    audio_url: '',
    sermon_notes: '',
    category: 'General',
  });
  const [mediaForm, setMediaForm] = useState({
    title: '',
    category: 'Conferences',
    media_type: 'image' as 'image' | 'video',
    media_url: '',
    platform: 'YouTube',
    caption: '',
    media_date: new Date().toISOString().slice(0, 10),
  });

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
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'leaders', payload: { ...leaderForm, hierarchy_rank: Number(leaderForm.hierarchy_rank) } }),
            });
            if (res.ok) {
              setLeaderForm({ full_name: '', official_position: '', hierarchy_rank: 10, department: '', photo_url: '', biography: '', responsibilities: '', ministry_experience: '', approved_public_contact: '' });
              await refresh();
              onSaved('Leader added to hierarchy.');
            } else {
              await reportError(res, 'Could not add leader.');
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-3"
        >
          <h2 className="font-serif-editorial text-2xl font-semibold">Add Leader to Hierarchy</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="text" required placeholder="Full Name" value={leaderForm.full_name} onChange={(e) => setLeaderForm({ ...leaderForm, full_name: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" required placeholder="Official Position" value={leaderForm.official_position} onChange={(e) => setLeaderForm({ ...leaderForm, official_position: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" required placeholder="Department" value={leaderForm.department} onChange={(e) => setLeaderForm({ ...leaderForm, department: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="number" min={1} placeholder="Hierarchy Rank (1 = Top)" value={leaderForm.hierarchy_rank} onChange={(e) => setLeaderForm({ ...leaderForm, hierarchy_rank: Number(e.target.value) })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />{' '}
              {uploadingPhoto ? 'Uploading Photo...' : leaderForm.photo_url ? 'Replace Portrait' : 'Upload Portrait Photo'}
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
          <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">Add Leader</button>
        </form>

        <div className="ctgm-surface border rounded p-6 space-y-2.5">
          <h3 className="font-serif-editorial text-xl font-semibold">Leadership Hierarchy ({leaders.length})</h3>
          {leaders.map((l) => (
            <div key={l.id} className="ctgm-surface-alt border rounded p-3 flex justify-between items-center gap-2">
              <div>
                <div className="font-semibold">#{l.hierarchy_rank} · {l.full_name}</div>
                <div className="ctgm-muted">{l.official_position} · {l.department}</div>
              </div>
              {canRectify && (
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
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'worship') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'departments', payload: deptForm }),
            });
            if (res.ok) {
              setDeptForm({ name: '', leader_name: '', description: '', rehearsal_schedule: '', worship_schedule: '' });
              await refresh();
              onSaved('Department saved.');
            } else {
              await reportError(res, 'Could not save department.');
            }
          }}
          className="ctgm-surface border rounded p-5 space-y-2.5"
        >
          <h3 className="font-serif-editorial text-xl font-semibold">Departments ({departments.length})</h3>
          <input type="text" required placeholder="Department Name (e.g. Praise and Worship)" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <input type="text" placeholder="Department Leader" value={deptForm.leader_name} onChange={(e) => setDeptForm({ ...deptForm, leader_name: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <input type="text" placeholder="Rehearsal Schedule" value={deptForm.rehearsal_schedule} onChange={(e) => setDeptForm({ ...deptForm, rehearsal_schedule: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <input type="text" placeholder="Worship Schedule" value={deptForm.worship_schedule} onChange={(e) => setDeptForm({ ...deptForm, worship_schedule: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <textarea rows={2} placeholder="Department description" value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="w-full py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">Add Department</button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'praise_worship_members', payload: memberForm }),
            });
            if (res.ok) {
              setMemberForm({ full_name: '', role_instrument: '', voice_section: '' });
              await refresh();
              onSaved('Worship team member added.');
            } else {
              await reportError(res, 'Could not add worship member.');
            }
          }}
          className="ctgm-surface border rounded p-5 space-y-2.5"
        >
          <h3 className="font-serif-editorial text-xl font-semibold">Worship Members ({worshipMembers.length})</h3>
          <input type="text" required placeholder="Member Full Name" value={memberForm.full_name} onChange={(e) => setMemberForm({ ...memberForm, full_name: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <input type="text" required placeholder="Role / Instrument" value={memberForm.role_instrument} onChange={(e) => setMemberForm({ ...memberForm, role_instrument: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <input type="text" placeholder="Voice Section" value={memberForm.voice_section} onChange={(e) => setMemberForm({ ...memberForm, voice_section: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="w-full py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">Add Member</button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'praise_worship_songs', payload: { ...songForm, scheduled_date: songForm.scheduled_date || null } }),
            });
            if (res.ok) {
              setSongForm({ title: '', musical_key: '', tempo: '', lead_minister: '', scheduled_date: '', notes: '' });
              await refresh();
              onSaved('Song added to worship list.');
            } else {
              await reportError(res, 'Could not add song.');
            }
          }}
          className="ctgm-surface border rounded p-5 space-y-2.5"
        >
          <h3 className="font-serif-editorial text-xl font-semibold">Song List ({worshipSongs.length})</h3>
          <input type="text" required placeholder="Song Title" value={songForm.title} onChange={(e) => setSongForm({ ...songForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="Key" value={songForm.musical_key} onChange={(e) => setSongForm({ ...songForm, musical_key: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Tempo" value={songForm.tempo} onChange={(e) => setSongForm({ ...songForm, tempo: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
          </div>
          <input type="text" placeholder="Lead Minister" value={songForm.lead_minister} onChange={(e) => setSongForm({ ...songForm, lead_minister: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="w-full py-2 rounded ctgm-btn-accent font-semibold cursor-pointer">Add Song</button>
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
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                table: 'projects',
                payload: {
                  ...prjForm,
                  budget_kes: Number(prjForm.budget_kes || 0),
                  start_date: prjForm.start_date || null,
                  expected_completion_date: prjForm.expected_completion_date || null,
                },
              }),
            });
            if (res.ok) {
              setPrjForm({ name: '', description: '', location: '', objectives: '', project_leader: '', budget_kes: '', start_date: '', expected_completion_date: '', status: 'active' });
              await refresh();
              onSaved('Project created.');
            } else {
              await reportError(res, 'Could not create project.');
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-3"
        >
          <h2 className="font-serif-editorial text-2xl font-semibold">Create Ministry Project</h2>
          <input type="text" required placeholder="Project Name" value={prjForm.name} onChange={(e) => setPrjForm({ ...prjForm, name: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="text" placeholder="Location" value={prjForm.location} onChange={(e) => setPrjForm({ ...prjForm, location: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Project Leader" value={prjForm.project_leader} onChange={(e) => setPrjForm({ ...prjForm, project_leader: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="number" required placeholder="Budget (KES)" value={prjForm.budget_kes} onChange={(e) => setPrjForm({ ...prjForm, budget_kes: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <select value={prjForm.status} onChange={(e) => setPrjForm({ ...prjForm, status: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
              <option value="planned">Planned</option><option value="active">Active</option><option value="completed">Completed</option>
            </select>
            <input type="date" value={prjForm.start_date} onChange={(e) => setPrjForm({ ...prjForm, start_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <input type="date" value={prjForm.expected_completion_date} onChange={(e) => setPrjForm({ ...prjForm, expected_completion_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
          </div>
          <textarea rows={2} placeholder="Objectives & Description" value={prjForm.description} onChange={(e) => setPrjForm({ ...prjForm, description: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">Save Project</button>
        </form>

        <div className="ctgm-surface border rounded p-6 space-y-2.5">
          <h3 className="font-serif-editorial text-xl font-semibold">Projects ({projects.length})</h3>
          {projects.map((p) => (
            <div key={p.id} className="ctgm-surface-alt border rounded p-3 flex justify-between items-center">
              <div>
                <div className="font-semibold">{p.name}</div>
                <div className="ctgm-muted font-mono-data">{p.location} · Budget KES {Number(p.budget_kes).toLocaleString()}</div>
              </div>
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
          ))}
        </div>
      </div>
    );
  }

  if (section === 'media') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'sermons', payload: serForm }),
            });
            if (res.ok) {
              setSerForm({ ...serForm, title: '', bible_reference: '', description: '', youtube_url: '', facebook_url: '', sermon_notes: '' });
              await refresh();
              onSaved('Sermon published.');
            } else {
              await reportError(res, 'Could not publish sermon.');
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-2.5"
        >
          <h2 className="font-serif-editorial text-2xl font-semibold">Publish Sermon ({sermons.length})</h2>
          <input type="text" required placeholder="Sermon Title" value={serForm.title} onChange={(e) => setSerForm({ ...serForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" required placeholder="Preacher" value={serForm.preacher} onChange={(e) => setSerForm({ ...serForm, preacher: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="date" value={serForm.sermon_date} onChange={(e) => setSerForm({ ...serForm, sermon_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <input type="text" placeholder="Bible Ref" value={serForm.bible_reference} onChange={(e) => setSerForm({ ...serForm, bible_reference: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
          </div>
          <input type="url" placeholder="YouTube Link" value={serForm.youtube_url} onChange={(e) => setSerForm({ ...serForm, youtube_url: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <input type="url" placeholder="Facebook Link" value={serForm.facebook_url} onChange={(e) => setSerForm({ ...serForm, facebook_url: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <textarea rows={2} placeholder="Description / Sermon Notes" value={serForm.description} onChange={(e) => setSerForm({ ...serForm, description: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">Publish Sermon</button>
        </form>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (mediaForm.media_type === 'image' && !mediaForm.media_url) {
              onSaved('Error: Please upload a photograph first before saving.');
              return;
            }
            const res = await fetch('/api/admin/resource', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ table: 'media_gallery', payload: mediaForm }),
            });
            if (res.ok) {
              setMediaForm({ ...mediaForm, title: '', media_url: '', caption: '' });
              await refresh();
              onSaved('Media item published.');
            } else {
              await reportError(res, 'Could not publish media item.');
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-2.5"
        >
          <h2 className="font-serif-editorial text-2xl font-semibold">Add Photo or Video ({media.length})</h2>
          <input type="text" required placeholder="Media Title" value={mediaForm.title} onChange={(e) => setMediaForm({ ...mediaForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={mediaForm.category} onChange={(e) => setMediaForm({ ...mediaForm, category: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
              <option>Conferences</option><option>Evangelism</option><option>Worship</option><option>Baptisms</option><option>Prayer meetings</option><option>Projects</option><option>Church activities</option>
            </select>
            <select value={mediaForm.media_type} onChange={(e) => setMediaForm({ ...mediaForm, media_type: e.target.value as 'image' | 'video' })} className="px-3 py-2 rounded border ctgm-surface">
              <option value="image">Photograph</option>
              <option value="video">Video Link</option>
            </select>
            <input type="date" value={mediaForm.media_date} onChange={(e) => setMediaForm({ ...mediaForm, media_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
          </div>
          {mediaForm.media_type === 'image' ? (
            <div className="space-y-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />{' '}
                {uploadingPhoto ? 'Uploading to Cloudinary...' : mediaForm.media_url ? 'Replace Photograph' : 'Upload Photograph'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) uploadTo(f, 'media-gallery', (url) => setMediaForm((prev) => ({ ...prev, media_url: url })));
                  }}
                  className="hidden"
                />
              </label>
              {mediaForm.media_url && (
                <div className="aspect-[16/9] max-w-xs rounded overflow-hidden border bg-black">
                  <img src={mediaForm.media_url} alt="Uploaded preview" className="w-full h-full object-cover" />
                </div>
              )}
            </div>
          ) : (
            <input type="url" required placeholder="YouTube or Facebook Video URL" value={mediaForm.media_url} onChange={(e) => setMediaForm({ ...mediaForm, media_url: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          )}
          <input type="text" placeholder="Caption" value={mediaForm.caption} onChange={(e) => setMediaForm({ ...mediaForm, caption: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" disabled={uploadingPhoto} className="px-4 py-2 rounded ctgm-btn-accent font-semibold cursor-pointer disabled:opacity-60">Save Media</button>
        </form>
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
