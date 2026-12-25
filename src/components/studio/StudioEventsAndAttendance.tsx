'use client';

import React, { useEffect, useState } from 'react';
import { Upload, Trash2, Download, Printer } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { hasPermission, canRectifyExisting } from '@/lib/permissions';
import { getNairobiToday } from '@/lib/daily-cycle';
import { exportAttendanceExcel, exportAttendancePdf } from '@/lib/reports';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import { DocumentAttachmentsPanel } from './DocumentAttachmentsPanel';
import type { AttendanceRecord, EventItem } from '@/lib/types';

export function StudioEventsAttendanceScriptures({
  section,
  onSaved,
}: {
  section: 'scriptures' | 'events' | 'attendance';
  onSaved: (msg: string) => void;
}) {
  const { scriptures, events, organization, user, refresh } = usePortal();
  const canRectify = canRectifyExisting(user);
  const [seedStartDate, setSeedStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [seeding, setSeeding] = useState(false);

  // Scriptures state
  const emptyScripture = {
    bible_book: '',
    chapter_verse: '',
    scripture_text: '',
    translation: 'KJV',
    copyright_notice: '',
    scripture_date: new Date().toISOString().slice(0, 10),
    reflection: '',
    prayer_title: '',
    prayer_points_text: '',
    prayer_text: '',
    contributor_name: '',
    visibility: 'published' as 'published' | 'leaders_only' | 'unpublished',
  };
  const [scForm, setScForm] = useState(emptyScripture);
  const [editingScriptureId, setEditingScriptureId] = useState<string | null>(null);

  // Events & Poster Upload state
  const emptyEvent = {
    title: '',
    description: '',
    theme: '',
    event_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    start_time: '',
    end_time: '',
    venue: '',
    main_speaker: '',
    participating_ministers: '',
    poster_url: '',
    poster_position: 'center center',
    additional_photos: [] as string[],
    status: 'upcoming' as EventItem['status'],
  };
  const [evForm, setEvForm] = useState(emptyEvent);
  const [editingEvId, setEditingEvId] = useState<string | null>(null);

  // Attendance state (Per-Day Independent Lists + Mission Filtering)
  const todayStr = getNairobiToday();
  const yesterdayStr = (() => {
    const [y, m, d] = todayStr.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  })();

  const [attRecords, setAttRecords] = useState<AttendanceRecord[]>([]);
  const [dailyGroups, setDailyGroups] = useState<
    Array<{ attendance_date: string; meeting_title: string; total_count: number; present_count: number }>
  >([]);
  const [missions, setMissions] = useState<string[]>([]);
  const [attFilters, setAttFilters] = useState({
    date: todayStr,
    meeting: '',
    month: '',
    year: '',
    church: '',
    eventId: '',
    q: '',
  });
  const [attForm, setAttForm] = useState({
    participant_name: '',
    church_name: '',
    church_location: '',
    phone_number: '',
    event_id: '',
    meeting_title: '',
    attendance_date: todayStr,
    status: 'Present' as AttendanceRecord['status'],
    category: 'Member' as AttendanceRecord['category'],
    remarks: '',
  });
  const [editingAttRow, setEditingAttRow] = useState<AttendanceRecord | null>(null);

  const loadAttendance = async () => {
    const params = new URLSearchParams();
    Object.entries(attFilters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    const res = await fetch(`/api/attendance?${params.toString()}`, { cache: 'no-store' });
    const data = await res.json();
    if (res.ok) {
      setAttRecords(data.records || []);
      if (Array.isArray(data.dailyGroups)) setDailyGroups(data.dailyGroups);
      if (Array.isArray(data.missions)) setMissions(data.missions);
    }
  };

  useEffect(() => {
    if (section === 'attendance') {
      loadAttendance();
    }
  }, [section, attFilters.date, attFilters.meeting, attFilters.month, attFilters.year, attFilters.church, attFilters.eventId, attFilters.q]);

  if (section === 'scriptures') {
    const runThreeYearAction = async (action: 'seed_3year' | 'repost_today') => {
      setSeeding(true);
      try {
        const res = await fetch('/api/admin/seed-3year', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, startDate: seedStartDate, days: 1095 }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          onSaved(`Error: ${data.error || 'Could not process 3-year daily schedule.'}`);
        } else if (action === 'repost_today') {
          await refresh();
          onSaved(`Reposted Morning Word (${data.date}): ${data.scripture} · Sermon: ${data.sermon}.`);
        } else {
          await refresh();
          onSaved(
            `3-Year Schedule ready: ${data.scripturesInserted} daily scriptures and ${data.sermonsInserted} morning sermons scheduled from ${data.startDate}.`
          );
        }
      } finally {
        setSeeding(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="ctgm-surface border rounded p-6 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-editorial text-2xl font-semibold">
                3-Year Daily Scriptures, Morning Sermons &amp; 6:00 AM Auto-Repost
              </h2>
              <p className="ctgm-muted mt-1">
                Automatically publishes and reposts a fresh daily KJV Scripture and Morning Sermon outline every morning (6:00 AM EAT) for the next 3 years (1,095 days).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-3 pt-1">
            <div>
              <label className="block font-medium mb-1">Start Date</label>
              <input
                type="date"
                value={seedStartDate}
                onChange={(e) => setSeedStartDate(e.target.value)}
                className="px-3 py-2 rounded border ctgm-surface font-mono-data"
              />
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={() => runThreeYearAction('seed_3year')}
              className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer disabled:opacity-60"
            >
              {seeding ? 'Scheduling 1,095 Days...' : 'Generate 3-Year Daily Schedule (1,095 Days)'}
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => runThreeYearAction('repost_today')}
              className="px-4 py-2 rounded ctgm-btn-accent font-semibold cursor-pointer disabled:opacity-60"
            >
              Repost This Morning’s Word Now
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const prayer_points = scForm.prayer_points_text
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean);
            const payload = {
              bible_book: scForm.bible_book,
              chapter_verse: scForm.chapter_verse,
              scripture_text: scForm.scripture_text,
              translation: scForm.translation,
              copyright_notice: scForm.copyright_notice,
              scripture_date: scForm.scripture_date,
              reflection: scForm.reflection,
              prayer_title: scForm.prayer_title || null,
              prayer_points,
              prayer_text: scForm.prayer_text || null,
              contributor_name: scForm.contributor_name || null,
              visibility: scForm.visibility,
              is_scheduled: true,
            };
            const res = await fetch('/api/admin/resource', {
              method: editingScriptureId ? 'PATCH' : 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                table: 'scriptures',
                id: editingScriptureId,
                payload,
              }),
            });
            if (res.ok) {
              setScForm(emptyScripture);
              setEditingScriptureId(null);
              await refresh();
              onSaved(editingScriptureId ? 'Daily scripture & prayer updated.' : 'Daily scripture & prayer saved.');
            } else {
              const d = await res.json().catch(() => ({}));
              onSaved(`Error: ${d.error || 'Could not save scripture.'}`);
            }
          }}
          className="ctgm-surface border rounded p-6 space-y-3 text-xs h-fit"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-editorial text-2xl font-semibold">
              {editingScriptureId ? 'Edit Daily Scripture & Prayer' : 'Publish or Schedule Scripture & Prayer'}
            </h2>
            {editingScriptureId && (
              <button
                type="button"
                onClick={() => {
                  setEditingScriptureId(null);
                  setScForm(emptyScripture);
                }}
                className="underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input type="text" required placeholder="Bible Book (e.g. Matthew)" value={scForm.bible_book} onChange={(e) => setScForm({ ...scForm, bible_book: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" required placeholder="Chapter & Verse (28:19-20)" value={scForm.chapter_verse} onChange={(e) => setScForm({ ...scForm, chapter_verse: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" required placeholder="Translation (KJV, NIV...)" value={scForm.translation} onChange={(e) => setScForm({ ...scForm, translation: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="date" required value={scForm.scripture_date} onChange={(e) => setScForm({ ...scForm, scripture_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
            <select value={scForm.visibility} onChange={(e) => setScForm({ ...scForm, visibility: e.target.value as 'published' | 'leaders_only' | 'unpublished' })} className="px-3 py-2 rounded border ctgm-surface">
              <option value="published">Published (Home &amp; Scriptures Page)</option>
              <option value="leaders_only">Leaders Only</option>
              <option value="unpublished">Unpublished (Hidden)</option>
            </select>
          </div>
          <textarea rows={3} required placeholder="Bible verse text..." value={scForm.scripture_text} onChange={(e) => setScForm({ ...scForm, scripture_text: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <textarea rows={2} placeholder="Daily devotional reflection..." value={scForm.reflection} onChange={(e) => setScForm({ ...scForm, reflection: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="border-t pt-3 space-y-2.5" style={{ borderColor: 'var(--ctgm-border)' }}>
            <div className="text-[11px] font-semibold uppercase tracking-wider ctgm-muted">Accompanying Daily Prayer</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input type="text" placeholder="Prayer Title (e.g. Prayer for Strength & Evangelism)" value={scForm.prayer_title} onChange={(e) => setScForm({ ...scForm, prayer_title: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="text" placeholder="Contributor / Author (Optional)" value={scForm.contributor_name} onChange={(e) => setScForm({ ...scForm, contributor_name: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            </div>
            <textarea rows={2} placeholder="Prayer points (one per line)..." value={scForm.prayer_points_text} onChange={(e) => setScForm({ ...scForm, prayer_points_text: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <textarea rows={3} placeholder="Full daily prayer text..." value={scForm.prayer_text} onChange={(e) => setScForm({ ...scForm, prayer_text: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          </div>
          <input type="text" placeholder="Translation copyright attribution (if applicable)" value={scForm.copyright_notice} onChange={(e) => setScForm({ ...scForm, copyright_notice: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
            {editingScriptureId ? 'Save Scripture & Prayer Changes' : 'Save Scripture & Prayer'}
          </button>
        </form>

        <div className="ctgm-surface border rounded p-6 space-y-3">
          <h3 className="font-serif-editorial text-xl font-semibold">Scheduled Scriptures &amp; Prayers ({scriptures.length})</h3>
          <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
            {scriptures.map((s) => (
              <div key={s.id} className="ctgm-surface-alt border rounded p-3 flex justify-between items-center gap-3">
                <div className="min-w-0">
                  <div className="font-semibold">{s.bible_book} {s.chapter_verse} ({s.translation})</div>
                  <div className="font-mono-data ctgm-muted">
                    {s.scripture_date} · {s.visibility || 'published'} {s.prayer_title ? `· Prayer: ${s.prayer_title}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingScriptureId(s.id);
                      setScForm({
                        bible_book: s.bible_book,
                        chapter_verse: s.chapter_verse,
                        scripture_text: s.scripture_text,
                        translation: s.translation || 'KJV',
                        copyright_notice: s.copyright_notice || '',
                        scripture_date: s.scripture_date,
                        reflection: s.reflection || '',
                        prayer_title: s.prayer_title || '',
                        prayer_points_text: Array.isArray(s.prayer_points) ? s.prayer_points.join('\n') : '',
                        prayer_text: s.prayer_text || '',
                        contributor_name: s.contributor_name || '',
                        visibility: (s.visibility || 'published') as 'published' | 'leaders_only' | 'unpublished',
                      });
                    }}
                    className="underline font-semibold cursor-pointer"
                  >
                    Edit
                  </button>
                  {canRectify && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/resource?table=scriptures&id=${s.id}`, { method: 'DELETE' });
                        if (res.ok) {
                          await refresh();
                          onSaved('Scripture removed.');
                        } else {
                          const d = await res.json().catch(() => ({}));
                          onSaved(`Error: ${d.error || 'Could not remove scripture.'}`);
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
        </div>
        </div>
      </div>
    );
  }

  if (section === 'events') {
    const uploadPoster = async (file: File, target: 'poster' | 'gallery') => {
      onSaved('Uploading poster photo...');
      const res = await uploadFileToMediaStorage(file, 'event-posters');
      if (!res.ok) {
        onSaved(`Error: ${res.error}`);
        return;
      }
      if (target === 'poster') {
        setEvForm((prev) => ({ ...prev, poster_url: res.url }));
        onSaved('Poster uploaded to Cloudinary.');
      } else {
        setEvForm((prev) => ({ ...prev, additional_photos: [...prev.additional_photos, res.url] }));
        onSaved('Additional event photo uploaded to Cloudinary.');
      }
    };

    const saveEvent = async (e: React.FormEvent) => {
      e.preventDefault();
      const payload = {
        ...evForm,
        end_date: evForm.end_date || null,
        participating_ministers: evForm.participating_ministers
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const method = editingEvId ? 'PATCH' : 'POST';
      const res = await fetch('/api/admin/resource', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ table: 'events', id: editingEvId, payload }),
      });
      if (res.ok) {
        setEvForm(emptyEvent);
        setEditingEvId(null);
        await refresh();
        onSaved(editingEvId ? 'Event & poster updated.' : 'Event & poster published.');
      } else {
        const d = await res.json().catch(() => ({}));
        onSaved(`Error: ${d.error || 'Could not save event.'}`);
      }
    };

    return (
      <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveEvent} className="ctgm-surface border rounded p-6 space-y-3 text-xs">
          <div className="flex justify-between items-center">
            <h2 className="font-serif-editorial text-2xl font-semibold">
              {editingEvId ? 'Edit Event & Poster' : 'Create Event & Upload Poster'}
            </h2>
            {editingEvId && (
              <button
                type="button"
                onClick={() => {
                  setEditingEvId(null);
                  setEvForm(emptyEvent);
                }}
                className="underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <input type="text" required placeholder="Event Title" value={evForm.title} onChange={(e) => setEvForm({ ...evForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input type="text" placeholder="Event Theme" value={evForm.theme} onChange={(e) => setEvForm({ ...evForm, theme: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <div>
              <label className="block text-[11px] ctgm-muted mb-0.5">Start Date (EAT)</label>
              <input type="date" required value={evForm.event_date} onChange={(e) => setEvForm({ ...evForm, event_date: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface font-mono-data" />
            </div>
            <div>
              <label className="block text-[11px] ctgm-muted mb-0.5">End Date (optional, multi-day)</label>
              <input type="date" value={evForm.end_date} onChange={(e) => setEvForm({ ...evForm, end_date: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface font-mono-data" />
            </div>
            <input type="text" placeholder="Starting Time" value={evForm.start_time} onChange={(e) => setEvForm({ ...evForm, start_time: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" placeholder="Ending Time" value={evForm.end_time} onChange={(e) => setEvForm({ ...evForm, end_time: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <input type="text" required placeholder="Venue" value={evForm.venue} onChange={(e) => setEvForm({ ...evForm, venue: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            <select value={evForm.status} onChange={(e) => setEvForm({ ...evForm, status: e.target.value as EventItem['status'] })} className="px-3 py-2 rounded border ctgm-surface">
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <input type="text" placeholder="Main Speaker" value={evForm.main_speaker} onChange={(e) => setEvForm({ ...evForm, main_speaker: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <input type="text" placeholder="Participating Ministers (comma separated)" value={evForm.participating_ministers} onChange={(e) => setEvForm({ ...evForm, participating_ministers: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
          <textarea rows={2} placeholder="Event Description" value={evForm.description} onChange={(e) => setEvForm({ ...evForm, description: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />

          {/* Dedicated Event Poster Upload & Crop/Position Controls */}
          <div className="ctgm-surface-alt border rounded p-4 space-y-2.5">
            <div className="font-semibold">Event Poster Upload (JPG, JPEG, PNG, WebP)</div>
            {evForm.poster_url && (
              <div className="aspect-[16/9] bg-black rounded overflow-hidden border">
                <img
                  src={optimizeCloudinaryUrl(evForm.poster_url, { width: 800 })}
                  alt="Poster preview"
                  style={{ objectPosition: evForm.poster_position }}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2 items-center">
              <label className="px-3 py-1.5 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {evForm.poster_url ? 'Replace Poster' : 'Upload Poster'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) uploadPoster(f, 'poster');
                  }}
                  className="hidden"
                />
              </label>
              <select
                value={evForm.poster_position}
                onChange={(e) => setEvForm({ ...evForm, poster_position: e.target.value })}
                className="px-2.5 py-1.5 rounded border ctgm-surface"
              >
                <option value="center center">Position: Center</option>
                <option value="center top">Position: Top</option>
                <option value="center bottom">Position: Bottom</option>
              </select>
              {evForm.poster_url && (
                <button
                  type="button"
                  onClick={() => setEvForm({ ...evForm, poster_url: '' })}
                  className="px-2.5 py-1.5 rounded border border-red-300 text-red-700 cursor-pointer"
                >
                  Delete Poster
                </button>
              )}
            </div>

            <div className="pt-2 border-t flex flex-wrap gap-2 items-center" style={{ borderColor: 'var(--ctgm-border)' }}>
              <label className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Add Extra Event Photo ({evForm.additional_photos.length})
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) uploadPoster(f, 'gallery');
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <button type="submit" className="w-full py-2.5 rounded ctgm-btn-primary font-semibold uppercase tracking-wider cursor-pointer">
            {editingEvId ? 'Save Event Changes' : 'Publish Event'}
          </button>
        </form>

        <div className="ctgm-surface border rounded p-6 space-y-3">
          <h3 className="font-serif-editorial text-xl font-semibold">Manage Events ({events.length})</h3>
          <div className="space-y-2.5 max-h-[540px] overflow-y-auto text-xs">
            {events.map((ev) => (
              <div key={ev.id} className="ctgm-surface-alt border rounded p-3 flex justify-between items-center gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {ev.poster_url && <img src={optimizeCloudinaryUrl(ev.poster_url, { width: 240 })} alt={ev.title} className="w-14 h-10 rounded object-cover border shrink-0" />}
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{ev.title}</div>
                    <div className="ctgm-muted font-mono-data">{ev.event_date} · {ev.status}</div>
                  </div>
                </div>
                {canRectify && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingEvId(ev.id);
                        setEvForm({
                          title: ev.title,
                          description: ev.description || '',
                          theme: ev.theme || '',
                          event_date: ev.event_date,
                          end_date: ev.end_date || '',
                          start_time: ev.start_time || '',
                          end_time: ev.end_time || '',
                          venue: ev.venue,
                          main_speaker: ev.main_speaker || '',
                          participating_ministers: (ev.participating_ministers || []).join(', '),
                          poster_url: ev.poster_url || '',
                          poster_position: ev.poster_position || 'center center',
                          additional_photos: ev.additional_photos || [],
                          status: ev.status,
                        });
                      }}
                      className="underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/resource?table=events&id=${ev.id}`, { method: 'DELETE' });
                        if (res.ok) {
                          await refresh();
                          onSaved('Event deleted.');
                        } else {
                          const d = await res.json().catch(() => ({}));
                          onSaved(`Error: ${d.error || 'Could not delete event.'}`);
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
      </div>

        <DocumentAttachmentsPanel
          section="events"
          recordId={editingEvId}
          heading="Event Documents (Budgets, Programmes, Invitations & Reports)"
          subtitle="Attach schedules, programmes, budgets, invitations, and post-event reports."
          onSaved={onSaved}
        />
      </div>
    );
  }

  // ATTENDANCE MANAGEMENT (Editable dates, duplicate guard, private phones)
  const canSeePhones = hasPermission(user, 'attendance.view_phones');

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await fetch('/api/attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(attForm),
          });
          const data = await res.json();
          if (!res.ok) {
            onSaved(`Error: ${data.error || 'Could not add attendance record.'}`);
          } else {
            const savedDate = attForm.attendance_date;
            const savedMeeting = attForm.meeting_title;
            setAttForm({ ...attForm, participant_name: '', phone_number: '', remarks: '' });
            setAttFilters((prev) => ({ ...prev, date: savedDate, month: '', year: '' }));
            await loadAttendance();
            await refresh();
            onSaved(`Attendance recorded into ${savedDate} — ${savedMeeting} list.`);
          }
        }}
        className="ctgm-surface border rounded p-6 space-y-3 text-xs"
      >
        <h2 className="font-serif-editorial text-2xl font-semibold">Record Attendance (Current or Historical Date)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input type="text" required placeholder="Participant Full Name" value={attForm.participant_name} onChange={(e) => setAttForm({ ...attForm, participant_name: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
          <input type="text" required placeholder="Church Name" value={attForm.church_name} onChange={(e) => setAttForm({ ...attForm, church_name: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
          <input type="text" placeholder="Church Location" value={attForm.church_location} onChange={(e) => setAttForm({ ...attForm, church_location: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
          <input type="text" placeholder="Phone (Admin Only)" value={attForm.phone_number} onChange={(e) => setAttForm({ ...attForm, phone_number: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
          <input type="text" required placeholder="Meeting / Event Name" value={attForm.meeting_title} onChange={(e) => setAttForm({ ...attForm, meeting_title: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
          <select value={attForm.event_id} onChange={(e) => setAttForm({ ...attForm, event_id: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
            <option value="">Link to Event (Optional)</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>{ev.title}</option>
            ))}
          </select>
          <input type="date" required value={attForm.attendance_date} onChange={(e) => setAttForm({ ...attForm, attendance_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
          <select value={attForm.category} onChange={(e) => setAttForm({ ...attForm, category: e.target.value as AttendanceRecord['category'] })} className="px-3 py-2 rounded border ctgm-surface">
            <option>Member</option>
            <option>Visitor</option>
            <option>New Convert</option>
            <option>Youth</option>
            <option>Child</option>
            <option>Minister</option>
          </select>
        </div>
        <button type="submit" className="px-5 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
          Save Attendance Entry
        </button>
      </form>

      <div className="ctgm-surface border rounded p-6 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-editorial text-xl font-semibold">
              Daily Attendance Lists —{' '}
              {attFilters.date
                ? `${attFilters.date}${attFilters.date === todayStr ? ' (Today)' : ''}`
                : 'All Dates'}{' '}
              {attFilters.meeting ? `· ${attFilters.meeting}` : ''} ({attRecords.length})
            </h3>
            {!canRectify && (
              <p className="ctgm-muted text-[11px] mt-0.5">
                Add-Only Mode: Only Manager or permitted leaders can edit or delete existing attendance records.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                exportAttendancePdf({
                  org: organization,
                  records: attRecords,
                  dateLabel: attFilters.date || 'All Dates',
                  churchName: attFilters.meeting || attFilters.church || 'All Missions & Churches',
                  includePhones: canSeePhones,
                  printableSignSheet: false,
                })
              }
              className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Download PDF
            </button>
            <button
              type="button"
              onClick={() => exportAttendanceExcel(attRecords, canSeePhones)}
              className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </button>
          </div>
        </div>

        {/* Independent Daily Lists & Mission Folder Switcher */}
        <div className="ctgm-surface-alt border rounded p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Select a Day &amp; Mission Attendance List:</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAttFilters({ ...attFilters, date: todayStr, month: '', year: '' })}
                className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                  attFilters.date === todayStr ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                }`}
              >
                Today ({todayStr})
              </button>
              <button
                type="button"
                onClick={() => setAttFilters({ ...attFilters, date: yesterdayStr, month: '', year: '' })}
                className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                  attFilters.date === yesterdayStr ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                }`}
              >
                Yesterday ({yesterdayStr})
              </button>
              <button
                type="button"
                onClick={() => setAttFilters({ ...attFilters, date: '', meeting: '', month: '', year: '' })}
                className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                  !attFilters.date && !attFilters.meeting ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                }`}
              >
                All Previous Lists
              </button>
            </div>
          </div>

          {dailyGroups.length > 0 && (
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-1">
              {dailyGroups.map((g, i) => {
                const isSelected = attFilters.date === g.attendance_date && attFilters.meeting === g.meeting_title;
                return (
                  <button
                    key={`${g.attendance_date}-${g.meeting_title}-${i}`}
                    type="button"
                    onClick={() =>
                      setAttFilters({
                        ...attFilters,
                        date: g.attendance_date,
                        meeting: g.meeting_title,
                        month: '',
                        year: '',
                      })
                    }
                    className={`px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                      isSelected ? 'ctgm-btn-accent border-transparent font-semibold' : 'ctgm-surface'
                    }`}
                  >
                    <span className="font-mono-data">{g.attendance_date}</span> — {g.meeting_title} ({g.present_count}/{g.total_count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <input type="text" placeholder="Search name/church..." value={attFilters.q} onChange={(e) => setAttFilters({ ...attFilters, q: e.target.value })} className="px-3 py-1.5 rounded border ctgm-surface" />
          <select value={attFilters.meeting} onChange={(e) => setAttFilters({ ...attFilters, meeting: e.target.value })} className="px-3 py-1.5 rounded border ctgm-surface">
            <option value="">All Missions / Events</option>
            {missions.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <input type="text" placeholder="Filter church..." value={attFilters.church} onChange={(e) => setAttFilters({ ...attFilters, church: e.target.value })} className="px-3 py-1.5 rounded border ctgm-surface" />
          <input type="date" value={attFilters.date} onChange={(e) => setAttFilters({ ...attFilters, date: e.target.value })} className="px-3 py-1.5 rounded border ctgm-surface font-mono-data" />
          <input type="month" value={attFilters.month} onChange={(e) => setAttFilters({ ...attFilters, month: e.target.value, date: '' })} className="px-3 py-1.5 rounded border ctgm-surface font-mono-data" />
          <input type="number" placeholder="Year (2026)" value={attFilters.year} onChange={(e) => setAttFilters({ ...attFilters, year: e.target.value, date: '' })} className="px-3 py-1.5 rounded border ctgm-surface font-mono-data" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Participant</th>
                <th className="py-2 pr-3">Church</th>
                {canSeePhones && <th className="py-2 pr-3">Phone (Admin)</th>}
                <th className="py-2 pr-3">Meeting</th>
                <th className="py-2 pr-3">Editable Date</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {attRecords.map((r, i) => {
                const isEditing = editingAttRow?.id === r.id;
                return (
                <tr key={r.id} className="border-b last:border-0" style={{ borderColor: 'var(--ctgm-border)' }}>
                  <td className="py-2 pr-3 font-mono-data">{i + 1}</td>
                  <td className="py-2 pr-3 font-semibold">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingAttRow.participant_name}
                        onChange={(e) => setEditingAttRow({ ...editingAttRow, participant_name: e.target.value })}
                        className="px-2 py-1 rounded border ctgm-surface w-36"
                      />
                    ) : (
                      r.participant_name
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingAttRow.church_name}
                        onChange={(e) => setEditingAttRow({ ...editingAttRow, church_name: e.target.value })}
                        className="px-2 py-1 rounded border ctgm-surface w-36"
                      />
                    ) : (
                      r.church_name
                    )}
                  </td>
                  {canSeePhones && (
                    <td className="py-2 pr-3 font-mono-data">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editingAttRow.phone_number || ''}
                          onChange={(e) => setEditingAttRow({ ...editingAttRow, phone_number: e.target.value })}
                          className="px-2 py-1 rounded border ctgm-surface w-28 font-mono-data"
                        />
                      ) : (
                        r.phone_number || '—'
                      )}
                    </td>
                  )}
                  <td className="py-2 pr-3">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingAttRow.meeting_title}
                        onChange={(e) => setEditingAttRow({ ...editingAttRow, meeting_title: e.target.value })}
                        className="px-2 py-1 rounded border ctgm-surface w-32"
                      />
                    ) : (
                      r.meeting_title
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    {canRectify ? (
                      <input
                        type="date"
                        value={isEditing ? editingAttRow.attendance_date : r.attendance_date}
                        onChange={async (e) => {
                          if (isEditing) {
                            setEditingAttRow({ ...editingAttRow, attendance_date: e.target.value });
                            return;
                          }
                          const res = await fetch('/api/attendance', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: r.id, attendance_date: e.target.value }),
                          });
                          if (res.ok) {
                            await loadAttendance();
                            onSaved('Attendance date updated.');
                          } else {
                            const d = await res.json().catch(() => ({}));
                            onSaved(`Error: ${d.error || 'Date update failed.'}`);
                          }
                        }}
                        className="px-2 py-1 rounded border ctgm-surface font-mono-data"
                      />
                    ) : (
                      <span className="font-mono-data">{r.attendance_date}</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    {canRectify ? (
                      <select
                        value={isEditing ? editingAttRow.status : r.status}
                        onChange={async (e) => {
                          if (isEditing) {
                            setEditingAttRow({ ...editingAttRow, status: e.target.value as AttendanceRecord['status'] });
                            return;
                          }
                          const res = await fetch('/api/attendance', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: r.id, status: e.target.value }),
                          });
                          if (res.ok) {
                            await loadAttendance();
                          } else {
                            const d = await res.json().catch(() => ({}));
                            onSaved(`Error: ${d.error || 'Status update failed.'}`);
                          }
                        }}
                        className="px-2 py-1 rounded border ctgm-surface"
                      >
                        <option>Present</option>
                        <option>Absent</option>
                        <option>Excused</option>
                      </select>
                    ) : (
                      <span>{r.status}</span>
                    )}
                  </td>
                  <td className="py-2 text-right whitespace-nowrap space-x-2">
                    {canRectify && isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch('/api/attendance', {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify(editingAttRow),
                            });
                            if (res.ok) {
                              setEditingAttRow(null);
                              await loadAttendance();
                              await refresh();
                              onSaved('Attendance record updated.');
                            } else {
                              const d = await res.json().catch(() => ({}));
                              onSaved(`Error: ${d.error || 'Could not update record.'}`);
                            }
                          }}
                          className="underline font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingAttRow(null)}
                          className="ctgm-muted underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : canRectify ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingAttRow({ ...r })}
                          className="underline font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(`/api/attendance?id=${r.id}`, { method: 'DELETE' });
                            if (res.ok) {
                              await loadAttendance();
                              await refresh();
                              onSaved('Attendance record deleted.');
                            } else {
                              const d = await res.json().catch(() => ({}));
                              onSaved(`Error: ${d.error || 'Could not delete record.'}`);
                            }
                          }}
                          className="text-red-600 cursor-pointer inline-flex align-middle"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : null}
                  </td>
                </tr>
              );})}
            </tbody>
          </table>
        </div>
      </div>

      <DocumentAttachmentsPanel
        section="attendance"
        heading="Attendance Sheets & Supporting Records (Confidential)"
        subtitle="Upload scanned attendance registers, Excel sheets, or follow-up documents."
        onSaved={onSaved}
      />
    </div>
  );
}
