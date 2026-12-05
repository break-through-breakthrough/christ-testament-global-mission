'use client';

import React, { useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { usePortal } from '@/components/PortalContext';
import { formatKES } from '@/lib/defaults';
import { exportAttendanceExcel, exportAttendancePdf } from '@/lib/reports';

export default function MinistryPage() {
  const {
    organization,
    leaders,
    departments,
    worshipMembers,
    worshipSongs,
    projects,
    attendance,
    impactSummary,
  } = usePortal();

  const [tab, setTab] = useState<'leaders' | 'worship' | 'projects' | 'attendance' | 'impact'>('leaders');
  const [attSearch, setAttSearch] = useState('');
  const [attDate, setAttDate] = useState('');
  const [attChurch, setAttChurch] = useState('');

  const filteredAttendance = useMemo(() => {
    return attendance.filter((r) => {
      if (attDate && r.attendance_date !== attDate) return false;
      if (attChurch && !r.church_name.toLowerCase().includes(attChurch.toLowerCase())) return false;
      const q = attSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        r.participant_name.toLowerCase().includes(q) ||
        r.church_name.toLowerCase().includes(q) ||
        r.meeting_title.toLowerCase().includes(q)
      );
    });
  }, [attendance, attSearch, attDate, attChurch]);

  const worshipDept = departments.find((d) => d.name.toLowerCase().includes('praise')) || null;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b pb-6" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
            Organization & Stewardship
          </div>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
            Ministry Directory, Departments, Projects & Attendance
          </h1>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {[
            { id: 'leaders', label: 'Leadership Hierarchy' },
            { id: 'worship', label: 'Praise & Worship Dept' },
            { id: 'projects', label: 'Ministry Projects' },
            { id: 'attendance', label: 'Attendance Register' },
            { id: 'impact', label: 'Missions & Impact' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-4 py-2 rounded border cursor-pointer ${
                tab === t.id ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 1. LEADERSHIP HIERARCHY */}
        {tab === 'leaders' && (
          <section className="space-y-6">
            {leaders.length > 0 ? (
              <div className="space-y-4">
                {leaders.map((l) => (
                  <div key={l.id} className="ctgm-surface border rounded p-6 flex flex-col sm:flex-row gap-5 items-start">
                    {l.photo_url ? (
                      <img src={l.photo_url} alt={l.full_name} className="w-24 h-24 rounded object-cover border shrink-0" />
                    ) : (
                      <div className="w-20 h-20 rounded ctgm-surface-alt border flex items-center justify-center font-serif-editorial text-2xl font-semibold shrink-0">
                        {l.full_name.split(' ').map((p) => p[0]).slice(0, 2).join('')}
                      </div>
                    )}
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                            Rank #{l.hierarchy_rank} · {l.department}
                          </div>
                          <h2 className="font-serif-editorial text-2xl font-semibold">{l.full_name}</h2>
                          <div className="text-xs font-medium ctgm-muted">{l.official_position}</div>
                        </div>
                        {l.approved_public_contact && (
                          <span className="text-xs px-2.5 py-1 rounded border ctgm-surface-alt">
                            {l.approved_public_contact}
                          </span>
                        )}
                      </div>
                      {l.biography && <p className="text-sm ctgm-muted leading-relaxed">{l.biography}</p>}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                        {l.responsibilities && (
                          <div><strong>Responsibilities:</strong> {l.responsibilities}</div>
                        )}
                        {l.ministry_experience && (
                          <div><strong>Experience:</strong> {l.ministry_experience}</div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No leadership directory entries yet. Administrators can add and rank leaders in Leadership Studio.
              </div>
            )}
          </section>
        )}

        {/* 2. PRAISE & WORSHIP DEPARTMENT */}
        {tab === 'worship' && (
          <section className="space-y-6">
            <div className="ctgm-surface border rounded p-6 space-y-3">
              <h2 className="font-serif-editorial text-2xl font-semibold">Praise & Worship Department</h2>
              <p className="text-sm ctgm-muted">
                {worshipDept?.description ||
                  'Department introduction, rehearsal schedules, worship schedules, team members, and song lists are managed by the Worship Department Leader.'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2">
                <div className="ctgm-surface-alt border rounded p-3">
                  <div className="font-semibold">Department Leader</div>
                  <div className="ctgm-muted mt-0.5">{worshipDept?.leader_name || 'Configured in Leadership Studio'}</div>
                </div>
                <div className="ctgm-surface-alt border rounded p-3">
                  <div className="font-semibold">Rehearsal Schedule</div>
                  <div className="ctgm-muted mt-0.5">{worshipDept?.rehearsal_schedule || 'Configured in Leadership Studio'}</div>
                </div>
                <div className="ctgm-surface-alt border rounded p-3">
                  <div className="font-semibold">Worship Schedule</div>
                  <div className="ctgm-muted mt-0.5">{worshipDept?.worship_schedule || 'Configured in Leadership Studio'}</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="ctgm-surface border rounded p-6 space-y-3">
                <h3 className="font-serif-editorial text-xl font-semibold">Team Members ({worshipMembers.length})</h3>
                {worshipMembers.length > 0 ? (
                  <ul className="divide-y text-xs" style={{ borderColor: 'var(--ctgm-border)' }}>
                    {worshipMembers.map((m) => (
                      <li key={m.id} className="py-2.5 flex justify-between">
                        <span className="font-semibold">{m.full_name}</span>
                        <span className="ctgm-muted">{m.role_instrument} {m.voice_section ? `· ${m.voice_section}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs ctgm-muted">No team members added yet.</p>
                )}
              </div>

              <div className="ctgm-surface border rounded p-6 space-y-3">
                <h3 className="font-serif-editorial text-xl font-semibold">Worship Song List ({worshipSongs.length})</h3>
                {worshipSongs.length > 0 ? (
                  <ul className="divide-y text-xs" style={{ borderColor: 'var(--ctgm-border)' }}>
                    {worshipSongs.map((s) => (
                      <li key={s.id} className="py-2.5 space-y-0.5">
                        <div className="flex justify-between font-semibold">
                          <span>{s.title}</span>
                          <span className="font-mono-data ctgm-muted">{s.musical_key} {s.tempo}</span>
                        </div>
                        <div className="ctgm-muted">{s.lead_minister} {s.notes ? `· ${s.notes}` : ''}</div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs ctgm-muted">No worship songs scheduled yet.</p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 3. MINISTRY PROJECTS */}
        {tab === 'projects' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {projects.length > 0 ? (
              projects.map((p) => {
                const raised = Number(p.raised_kes || 0);
                const spent = Number(p.expenditure_kes || 0);
                const budget = Number(p.budget_kes || 0);
                const pct = budget > 0 ? Math.min(100, Math.round((raised / budget) * 100)) : 0;
                return (
                  <div key={p.id} className="ctgm-surface border rounded p-6 space-y-4">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="text-xs ctgm-muted">{p.location || 'Ministry Project'} · Leader: {p.project_leader || 'TBA'}</div>
                        <h2 className="font-serif-editorial text-2xl font-semibold">{p.name}</h2>
                      </div>
                      <span className="text-xs px-2.5 py-1 rounded border ctgm-surface-alt uppercase font-semibold">
                        {p.status}
                      </span>
                    </div>
                    {p.description && <p className="text-xs ctgm-muted leading-relaxed">{p.description}</p>}
                    {p.objectives && <p className="text-xs"><strong>Objectives:</strong> {p.objectives}</p>}

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between font-mono-data">
                        <span>Raised: {formatKES(raised)} ({pct}%)</span>
                        <span>Budget: {formatKES(budget)}</span>
                      </div>
                      <div className="w-full h-2 rounded ctgm-surface-alt overflow-hidden">
                        <div className="h-full" style={{ width: `${pct}%`, backgroundColor: 'var(--ctgm-accent)' }} />
                      </div>
                      <div className="flex justify-between font-mono-data ctgm-muted">
                        <span>Expenditure: {formatKES(spent)}</span>
                        <span>Balance: {formatKES(raised - spent)}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="md:col-span-2 ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No ministry projects created yet. Administrators can publish projects in Leadership Studio.
              </div>
            )}
          </section>
        )}

        {/* 4. PUBLIC ATTENDANCE REGISTER (ZERO PHONE NUMBERS) */}
        {tab === 'attendance' && (
          <section className="space-y-4">
            <div className="ctgm-surface border rounded p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif-editorial text-2xl font-semibold">Public Attendance Register</h2>
                  <p className="text-xs ctgm-muted">
                    Participant phone numbers are strictly private and never included in public views or public reports.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportAttendancePdf({
                        org: organization,
                        records: filteredAttendance,
                        churchName: attChurch || 'All Churches',
                        dateLabel: attDate || new Date().toISOString().slice(0, 10),
                        includePhones: false,
                        printableSignSheet: true,
                      })
                    }
                    className="px-3 py-1.5 rounded border ctgm-surface text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Printable Sign Sheet (PDF)
                  </button>
                  <button
                    type="button"
                    onClick={() => exportAttendanceExcel(filteredAttendance, false)}
                    className="px-3 py-1.5 rounded border ctgm-surface text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Excel
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 ctgm-muted" />
                  <input
                    type="text"
                    value={attSearch}
                    onChange={(e) => setAttSearch(e.target.value)}
                    placeholder="Search participant or meeting..."
                    className="w-full pl-8 pr-3 py-2 rounded border ctgm-surface text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={attChurch}
                  onChange={(e) => setAttChurch(e.target.value)}
                  placeholder="Filter by church name..."
                  className="px-3 py-2 rounded border ctgm-surface text-xs"
                />
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="px-3 py-2 rounded border ctgm-surface text-xs font-mono-data"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Participant Name</th>
                      <th className="py-2 pr-3">Church Name</th>
                      <th className="py-2 pr-3">Event / Meeting</th>
                      <th className="py-2 pr-3">Attendance Date</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAttendance.map((r, i) => (
                      <tr key={r.id} className="border-b last:border-0" style={{ borderColor: 'var(--ctgm-border)' }}>
                        <td className="py-2.5 pr-3 font-mono-data ctgm-muted">{i + 1}</td>
                        <td className="py-2.5 pr-3 font-semibold">{r.participant_name}</td>
                        <td className="py-2.5 pr-3">{r.church_name}</td>
                        <td className="py-2.5 pr-3">{r.meeting_title}</td>
                        <td className="py-2.5 pr-3 font-mono-data">{r.attendance_date}</td>
                        <td className="py-2.5">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredAttendance.length === 0 && (
                  <p className="text-xs ctgm-muted py-6 text-center">No attendance records match the selected filters.</p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 5. MISSIONS & IMPACT AGGREGATES */}
        {tab === 'impact' && (
          <section className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="ctgm-surface border rounded p-5">
                <div className="text-xs uppercase tracking-wider ctgm-muted font-semibold">Souls Saved</div>
                <div className="font-serif-editorial text-3xl font-semibold mt-1">{impactSummary.soulsSaved}</div>
              </div>
              <div className="ctgm-surface border rounded p-5">
                <div className="text-xs uppercase tracking-wider ctgm-muted font-semibold">Water Baptisms</div>
                <div className="font-serif-editorial text-3xl font-semibold mt-1">{impactSummary.baptisms}</div>
              </div>
              <div className="ctgm-surface border rounded p-5">
                <div className="text-xs uppercase tracking-wider ctgm-muted font-semibold">Recorded Attendance</div>
                <div className="font-serif-editorial text-3xl font-semibold mt-1">{impactSummary.totalAttendance}</div>
              </div>
            </div>

            <div className="ctgm-surface border rounded p-5">
              <h2 className="font-serif-editorial text-xl font-semibold mb-3">Approved Evangelism & Baptism Summary</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Location</th>
                      <th className="py-2 pr-3">Minister</th>
                      <th className="py-2 pr-3">Follow-up</th>
                      <th className="py-2 text-right">Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {impactSummary.records.map((rec) => (
                      <tr key={rec.id} className="border-b last:border-0" style={{ borderColor: 'var(--ctgm-border)' }}>
                        <td className="py-2.5 pr-3 font-mono-data">{rec.record_date}</td>
                        <td className="py-2.5 pr-3 capitalize">{rec.record_type}</td>
                        <td className="py-2.5 pr-3">{rec.location}</td>
                        <td className="py-2.5 pr-3">{rec.minister_responsible || '—'}</td>
                        <td className="py-2.5 pr-3">{rec.follow_up_progress || '—'}</td>
                        <td className="py-2.5 text-right font-mono-data font-semibold">{rec.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {impactSummary.records.length === 0 && (
                  <p className="text-xs ctgm-muted py-6 text-center">No public impact records published yet.</p>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
