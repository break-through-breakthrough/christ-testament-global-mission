'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, Search } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { usePortal } from '@/components/PortalContext';
import { formatKES } from '@/lib/defaults';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { isFinanceOfficer } from '@/lib/permissions';
import { exportAttendanceExcel, exportAttendancePdf } from '@/lib/reports';

export default function MinistryPage() {
  const {
    user,
    organization,
    leaders,
    projects,
    attendance,
    impactSummary,
  } = usePortal();

  const canSeeFinance = isFinanceOfficer(user);
  const [tab, setTab] = useState<'leaders' | 'departments' | 'projects' | 'attendance' | 'impact'>('leaders');

  useEffect(() => {
    const syncTab = () => {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t === 'leaders' || t === 'departments' || t === 'projects' || t === 'attendance' || t === 'impact') {
        setTab(t);
      }
    };
    syncTab();
    window.addEventListener('popstate', syncTab);
    return () => window.removeEventListener('popstate', syncTab);
  }, []);

  const departmentGroups = useMemo(() => {
    const map = new Map<string, typeof leaders>();
    for (const l of leaders) {
      const dept = l.department || 'General Ministry';
      const arr = map.get(dept) || [];
      arr.push(l);
      map.set(dept, arr);
    }
    return Array.from(map.entries());
  }, [leaders]);
  const [attSearch, setAttSearch] = useState('');
  const [attDate, setAttDate] = useState('');
  const [attMission, setAttMission] = useState('');
  const [attChurch, setAttChurch] = useState('');

  const missionNames = useMemo(
    () => Array.from(new Set(attendance.map((r) => r.meeting_title).filter(Boolean))),
    [attendance]
  );

  const filteredAttendance = useMemo(() => {
    return attendance.filter((r) => {
      if (attDate && r.attendance_date !== attDate) return false;
      if (attMission && r.meeting_title !== attMission) return false;
      if (attChurch && !r.church_name.toLowerCase().includes(attChurch.toLowerCase())) return false;
      const q = attSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        r.participant_name.toLowerCase().includes(q) ||
        r.church_name.toLowerCase().includes(q) ||
        r.meeting_title.toLowerCase().includes(q)
      );
    });
  }, [attendance, attSearch, attDate, attMission, attChurch]);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Ministry & Impact' },
          ]}
          backHref="/"
          backLabel="Home"
        />
        <div className="border-b pb-6" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
            Organization & Stewardship
          </div>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
            Ministry Leadership, Attendance &amp; Impact
          </h1>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {[
            { id: 'leaders', label: 'Leadership Hierarchy' },
            { id: 'departments', label: 'Departments' },
            { id: 'projects', label: 'Ministry Projects' },
            { id: 'attendance', label: 'Daily Attendance Register' },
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
                      <img src={optimizeCloudinaryUrl(l.photo_url, { width: 240 })} alt={l.full_name} className="w-24 h-24 rounded object-cover border shrink-0" />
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

        {/* 1b. DEPARTMENTS */}
        {tab === 'departments' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {departmentGroups.length > 0 ? (
              departmentGroups.map(([deptName, deptLeaders]) => (
                <div key={deptName} className="ctgm-surface border rounded p-6 space-y-3">
                  <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                    Ministry Department
                  </div>
                  <h2 className="font-serif-editorial text-2xl font-semibold">{deptName}</h2>
                  <div className="space-y-2 text-xs">
                    {deptLeaders.map((dl) => (
                      <div key={dl.id} className="ctgm-surface-alt border rounded p-3">
                        <div className="font-semibold">{dl.full_name} — {dl.official_position}</div>
                        {dl.responsibilities && <p className="ctgm-muted mt-1">{dl.responsibilities}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="md:col-span-2 ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No department details configured yet.
              </div>
            )}
          </section>
        )}

        {/* 2. MINISTRY PROJECTS (Public overview; financials restricted to Finance Leaders) */}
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
                        <div className="text-xs ctgm-muted">{p.location || 'Ministry Project'} · Coordinator: {p.project_leader || 'TBA'}</div>
                        <h2 className="font-serif-editorial text-2xl font-semibold">{p.name}</h2>
                      </div>
                      <span className="text-xs px-2.5 py-1 rounded border ctgm-surface-alt uppercase font-semibold">
                        {p.status}
                      </span>
                    </div>
                    {p.description && <p className="text-xs ctgm-muted leading-relaxed">{p.description}</p>}
                    {p.objectives && <p className="text-xs"><strong>Objectives &amp; Purpose:</strong> {p.objectives}</p>}
                    {Array.isArray(p.photos) && p.photos.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {p.photos.slice(0, 4).map((photoUrl, idx) => (
                          <img key={idx} src={optimizeCloudinaryUrl(photoUrl, { width: 640 })} alt={`${p.name} progress`} className="w-full h-32 object-cover rounded border" />
                        ))}
                      </div>
                    )}
                    {Array.isArray(p.progress_reports) && p.progress_reports.length > 0 && (
                      <div className="ctgm-surface-alt border rounded p-3 space-y-1 text-xs">
                        <div className="font-semibold">Progress Updates</div>
                        {p.progress_reports.slice(0, 3).map((rep, idx) => (
                          <div key={idx} className="ctgm-muted">
                            <span className="font-mono-data">{rep.date}:</span> {rep.summary}
                          </div>
                        ))}
                      </div>
                    )}

                    {canSeeFinance && (
                      <div className="space-y-2 text-xs pt-2 border-t" style={{ borderColor: 'var(--ctgm-border)' }}>
                        <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                          Leaders-Only Financial Summary
                        </div>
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
                    )}
                  </div>
                );
              })
            ) : (
              <div className="md:col-span-2 ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No ministry projects published yet.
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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 ctgm-muted" />
                  <input
                    type="text"
                    value={attSearch}
                    onChange={(e) => setAttSearch(e.target.value)}
                    placeholder="Search participant..."
                    className="w-full pl-8 pr-3 py-2 rounded border ctgm-surface text-xs"
                  />
                </div>
                <select
                  value={attMission}
                  onChange={(e) => setAttMission(e.target.value)}
                  className="px-3 py-2 rounded border ctgm-surface text-xs"
                >
                  <option value="">All Missions / Meetings</option>
                  {missionNames.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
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

            <div className="ctgm-surface border rounded p-5 space-y-4">
              <h2 className="font-serif-editorial text-xl font-semibold">Approved Ministry Impact Stories &amp; Summary</h2>
              {impactSummary.records.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {impactSummary.records.map((rec) => (
                    <div key={rec.id} className="ctgm-surface-alt border rounded p-4 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                          {rec.category || rec.record_type} · {rec.record_date}
                        </span>
                        <span className="px-2 py-0.5 rounded border font-mono-data font-semibold">
                          Count: {rec.count}
                        </span>
                      </div>
                      <div className="font-serif-editorial text-lg font-semibold">
                        {rec.title || `${rec.record_type} — ${rec.location}`}
                      </div>
                      <div className="ctgm-muted">Location: {rec.location} · Minister: {rec.minister_responsible || 'CTGM Team'}</div>
                      {rec.description && <p className="leading-relaxed">{rec.description}</p>}
                      {rec.follow_up_progress && <p className="ctgm-muted"><strong>Follow-up:</strong> {rec.follow_up_progress}</p>}
                      {Array.isArray(rec.photos) && rec.photos.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          {rec.photos.slice(0, 4).map((url, idx) => (
                            <img
                              key={idx}
                              src={optimizeCloudinaryUrl(url, { width: 520 })}
                              alt={rec.title || rec.location}
                              className="w-full h-28 object-cover rounded border"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs ctgm-muted py-4 text-center">No public impact records published yet.</p>
              )}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
