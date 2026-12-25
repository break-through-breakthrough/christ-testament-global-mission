'use client';

import React, { useEffect, useState } from 'react';
import { FileText, Lock, Plus, Search, Trash2 } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { getNairobiToday } from '@/lib/daily-cycle';
import { canRectifyExisting, hasPermission } from '@/lib/permissions';
import type { LeadershipMinuteItem } from '@/lib/types';
import { DocumentAttachmentsPanel } from './DocumentAttachmentsPanel';

export function StudioMinutes({ onSaved }: { onSaved: (msg: string) => void }) {
  const { user } = usePortal();
  const canMinutes = hasPermission(user, 'minutes.manage');
  const canDelete = canRectifyExisting(user);

  const emptyForm = {
    meeting_title: '',
    meeting_date: getNairobiToday(),
    venue: '',
    chairperson: '',
    secretary: user?.full_name || '',
    attendees: '',
    agenda: '',
    discussions: '',
    resolutions: '',
    action_points: '',
    next_meeting_date: '',
  };

  const [minutes, setMinutes] = useState<LeadershipMinuteItem[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadMinutes = async (q = search) => {
    if (!canMinutes) return;
    setLoading(true);
    try {
      const url = q.trim()
        ? `/api/admin/minutes?q=${encodeURIComponent(q.trim())}`
        : '/api/admin/minutes';
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setMinutes(d.minutes || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMinutes();
  }, [canMinutes]);

  if (!canMinutes) {
    return (
      <div className="ctgm-surface border rounded p-6 text-xs ctgm-muted flex items-center gap-2">
        <Lock className="w-4 h-4 shrink-0" />
        Leaders&apos; Minutes and Records are strictly private to authorized ministry leaders.
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = editingId ? 'PATCH' : 'POST';
    const res = await fetch('/api/admin/minutes', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editingId ? { id: editingId, ...form } : form),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      onSaved(`Error: ${d.error || 'Could not save meeting minutes.'}`);
      return;
    }
    setForm({ ...emptyForm, meeting_date: getNairobiToday() });
    setEditingId(null);
    await loadMinutes();
    onSaved(editingId ? 'Leadership minutes updated.' : 'Leadership minutes recorded.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
      <form onSubmit={handleSubmit} className="lg:col-span-6 ctgm-surface border rounded p-6 space-y-3 h-fit">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-widest font-semibold flex items-center gap-1.5" style={{ color: 'var(--ctgm-secondary)' }}>
              <Lock className="w-3.5 h-3.5" /> Private Leadership Records Only
            </div>
            <h2 className="font-serif-editorial text-2xl font-semibold mt-0.5">
              {editingId ? "Edit Leaders' Minutes" : "Record Leaders' Minutes"}
            </h2>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm({ ...emptyForm, meeting_date: getNairobiToday() });
              }}
              className="underline cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <input
          type="text"
          required
          placeholder="Meeting Title (e.g. Monthly Executive Leadership Council)"
          value={form.meeting_title}
          onChange={(e) => setForm({ ...form, meeting_title: e.target.value })}
          className="w-full px-3 py-2 rounded border ctgm-surface"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block font-medium mb-1">Meeting Date</label>
            <input
              type="date"
              required
              value={form.meeting_date}
              onChange={(e) => setForm({ ...form, meeting_date: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface font-mono-data"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Venue / Platform</label>
            <input
              type="text"
              placeholder="Sanctuary / Online"
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            />
          </div>
          <input
            type="text"
            placeholder="Chairperson"
            value={form.chairperson}
            onChange={(e) => setForm({ ...form, chairperson: e.target.value })}
            className="px-3 py-2 rounded border ctgm-surface"
          />
          <input
            type="text"
            placeholder="Secretary / Recorder"
            value={form.secretary}
            onChange={(e) => setForm({ ...form, secretary: e.target.value })}
            className="px-3 py-2 rounded border ctgm-surface"
          />
        </div>

        <input
          type="text"
          placeholder="Attendees (comma separated)"
          value={form.attendees}
          onChange={(e) => setForm({ ...form, attendees: e.target.value })}
          className="w-full px-3 py-2 rounded border ctgm-surface"
        />

        <textarea
          rows={2}
          placeholder="Agenda items..."
          value={form.agenda}
          onChange={(e) => setForm({ ...form, agenda: e.target.value })}
          className="w-full px-3 py-2 rounded border ctgm-surface"
        />

        <textarea
          rows={4}
          required
          placeholder="Leadership Discussions & Decisions..."
          value={form.discussions}
          onChange={(e) => setForm({ ...form, discussions: e.target.value })}
          className="w-full px-3 py-2 rounded border ctgm-surface"
        />

        <textarea
          rows={3}
          placeholder="Resolutions Passed..."
          value={form.resolutions}
          onChange={(e) => setForm({ ...form, resolutions: e.target.value })}
          className="w-full px-3 py-2 rounded border ctgm-surface"
        />

        <textarea
          rows={2}
          placeholder="Action Points & Responsible Leaders..."
          value={form.action_points}
          onChange={(e) => setForm({ ...form, action_points: e.target.value })}
          className="w-full px-3 py-2 rounded border ctgm-surface"
        />

        <div>
          <label className="block font-medium mb-1">Next Scheduled Meeting Date (Optional)</label>
          <input
            type="date"
            value={form.next_meeting_date}
            onChange={(e) => setForm({ ...form, next_meeting_date: e.target.value })}
            className="px-3 py-2 rounded border ctgm-surface font-mono-data"
          />
        </div>

        <button type="submit" className="w-full py-2.5 rounded ctgm-btn-primary font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> {editingId ? 'Save Updated Minutes' : 'Save Minutes Record'}
        </button>
      </form>

      <div className="lg:col-span-6 ctgm-surface border rounded p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif-editorial text-xl font-semibold flex items-center gap-2">
            <FileText className="w-4 h-4" /> Previous Meeting Records ({minutes.length})
          </h3>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 ctgm-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              loadMinutes(e.target.value);
            }}
            placeholder="Search minutes by title, resolution, or discussion..."
            className="w-full pl-8 pr-3 py-2 rounded border ctgm-surface"
          />
        </div>

        <div className="space-y-3 max-h-[640px] overflow-y-auto">
          {loading && <div className="ctgm-muted py-4 text-center">Loading minutes...</div>}
          {!loading &&
            minutes.map((m) => (
              <div key={m.id} className="ctgm-surface-alt border rounded p-4 space-y-2">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-mono-data text-[11px] ctgm-muted">
                      {m.meeting_date} {m.venue ? `· ${m.venue}` : ''} {m.chairperson ? `· Chair: ${m.chairperson}` : ''}
                    </div>
                    <div className="font-serif-editorial text-lg font-semibold">{m.meeting_title}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(m.id);
                        setForm({
                          meeting_title: m.meeting_title,
                          meeting_date: m.meeting_date,
                          venue: m.venue || '',
                          chairperson: m.chairperson || '',
                          secretary: m.secretary || '',
                          attendees: m.attendees || '',
                          agenda: m.agenda || '',
                          discussions: m.discussions || '',
                          resolutions: m.resolutions || '',
                          action_points: m.action_points || '',
                          next_meeting_date: m.next_meeting_date || '',
                        });
                      }}
                      className="underline font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/admin/minutes?id=${m.id}`, { method: 'DELETE' });
                          if (res.ok) {
                            await loadMinutes();
                            onSaved('Minutes record deleted.');
                          } else {
                            const d = await res.json().catch(() => ({}));
                            onSaved(`Error: ${d.error || 'Could not delete minutes.'}`);
                          }
                        }}
                        className="text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {m.attendees && (
                  <div className="ctgm-muted">
                    <strong>Attendees:</strong> {m.attendees}
                  </div>
                )}
                {m.agenda && (
                  <div>
                    <strong>Agenda:</strong> <span className="whitespace-pre-line">{m.agenda}</span>
                  </div>
                )}
                <div>
                  <strong>Discussions &amp; Decisions:</strong>
                  <p className="mt-0.5 whitespace-pre-line">{m.discussions}</p>
                </div>
                {m.resolutions && (
                  <div>
                    <strong>Resolutions:</strong>
                    <p className="mt-0.5 whitespace-pre-line">{m.resolutions}</p>
                  </div>
                )}
                {m.action_points && (
                  <div>
                    <strong>Action Points:</strong>
                    <p className="mt-0.5 whitespace-pre-line">{m.action_points}</p>
                  </div>
                )}
              </div>
            ))}
          {!loading && minutes.length === 0 && (
            <div className="ctgm-muted py-6 text-center">No leadership minutes recorded yet.</div>
          )}
        </div>
      </div>

      <div className="lg:col-span-12">
        <DocumentAttachmentsPanel
          section="minutes"
          heading="Meeting Minutes & Confidential Administrative Documents"
          subtitle="Attach signed meeting minutes, resolutions, and supporting records."
          onSaved={onSaved}
        />
      </div>
    </div>
  );
}
