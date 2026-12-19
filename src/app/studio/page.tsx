'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { PasswordInput } from '@/components/PasswordInput';
import { usePortal } from '@/components/PortalContext';
import { AuthDialog } from '@/components/AuthDialog';
import { ROLE_LABELS, canAccessStudio, hasPermission } from '@/lib/permissions';
import { StudioOrgAndSecurity } from '@/components/studio/StudioOrgAndTheme';
import { StudioEventsAttendanceScriptures } from '@/components/studio/StudioEventsAndAttendance';
import { StudioFinanceMpesaImpact } from '@/components/studio/StudioFinanceAndMpesa';
import { StudioMinistryModeration } from '@/components/studio/StudioMinistryAndModeration';
import { StudioExcelImport } from '@/components/studio/StudioExcelImport';
import { StudioMinutes } from '@/components/studio/StudioMinutes';
import { StudioMediaManager } from '@/components/studio/StudioMediaManager';
import { StudioNotifications } from '@/components/studio/StudioNotifications';
import { StudioSectionVisibility } from '@/components/studio/StudioSectionVisibility';

type StudioTab =
  | 'org'
  | 'sections'
  | 'scriptures'
  | 'events'
  | 'attendance'
  | 'finance'
  | 'mpesa'
  | 'impact'
  | 'leaders'
  | 'minutes'
  | 'projects'
  | 'media'
  | 'moderation'
  | 'notifications'
  | 'theme'
  | 'users'
  | 'security'
  | 'reports'
  | 'import';

const STUDIO_NAV: Array<{ id: StudioTab; label: string; permissions: string[] }> = [
  { id: 'org', label: '1. Organization, Logo & Contact', permissions: ['org.manage'] },
  { id: 'sections', label: '2. Publish / Hide Website Sections', permissions: ['sections.publish', 'org.manage'] },
  { id: 'scriptures', label: '3. Daily Scriptures & Prayers', permissions: ['scriptures.manage'] },
  { id: 'events', label: '4. Events & Posters', permissions: ['events.manage'] },
  { id: 'attendance', label: '5. Daily Attendance Lists', permissions: ['attendance.manage'] },
  { id: 'finance', label: '6. Financial Records', permissions: ['finance.manage'] },
  { id: 'mpesa', label: '7. M-Pesa Settings & Verification', permissions: ['mpesa.manage'] },
  { id: 'impact', label: '8. Impact Records & Souls', permissions: ['impact.manage'] },
  { id: 'leaders', label: '9. Leadership Directory', permissions: ['leaders.manage'] },
  { id: 'minutes', label: "10. Leaders' Minutes & Records", permissions: ['minutes.manage'] },
  { id: 'projects', label: '11. Projects', permissions: ['projects.manage'] },
  { id: 'media', label: '12. Sermons, Albums & Gallery', permissions: ['media.manage', 'sermons.manage'] },
  { id: 'moderation', label: '13. Updates, Prayers & Comments', permissions: ['updates.manage', 'prayers.view', 'comments.moderate'] },
  { id: 'theme', label: '14. Theme Studio', permissions: ['theme.manage'] },
  { id: 'users', label: '15. Members, Sections & Audit Logs', permissions: ['users.manage'] },
  { id: 'security', label: '16. Authorization Code & Quick PIN', permissions: ['security.manage'] },
  { id: 'reports', label: '17. Reports & Analytics', permissions: ['reports.export', 'finance.manage'] },
  { id: 'import', label: '18. Excel Sheet Import', permissions: ['attendance.manage', 'org.manage'] },
  { id: 'notifications', label: '19. Mobile Push Alerts', permissions: ['updates.manage', 'org.manage'] },
];

export default function StudioPage() {
  const { user, loading, refresh, signOut } = usePortal();
  const [tab, setTab] = useState<StudioTab>('org');
  const [authOpen, setAuthOpen] = useState(false);
  const [quickPin, setQuickPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const visibleNav = useMemo(
    () =>
      STUDIO_NAV.filter((item) =>
        item.permissions.some((perm) => hasPermission(user, perm))
      ),
    [user]
  );

  useEffect(() => {
    if (visibleNav.length > 0 && !visibleNav.some((item) => item.id === tab)) {
      setTab(visibleNav[0].id);
    }
  }, [visibleNav, tab]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    const ms = msg.startsWith('Error:') ? 10000 : 4500;
    setTimeout(() => setStatusMsg(''), ms);
  };

  const handleQuickPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    setPinLoading(true);
    try {
      const res = await fetch('/api/auth/quick-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: quickPin }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid Manager Quick PIN.');
      setQuickPin('');
      await refresh();
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Quick PIN failed.');
    } finally {
      setPinLoading(false);
    }
  };

  const authorized = canAccessStudio(user);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10">
        {loading ? (
          <div className="p-8 text-center text-sm ctgm-muted">Loading Leadership Portal...</div>
        ) : !authorized ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {/* Manager Portal Quick PIN Unlock */}
            <form onSubmit={handleQuickPin} className="ctgm-surface border rounded p-7 space-y-4">
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Manager Portal Access
              </div>
              <h1 className="font-serif-editorial text-3xl font-semibold">Quick PIN Unlock</h1>
              <p className="text-xs ctgm-muted leading-relaxed">
                Authorized ministry managers can unlock the Manager Portal directly using the Manager Quick PIN.
              </p>
              {pinError && (
                <div className="p-2.5 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{pinError}</div>
              )}
              <div>
                <PasswordInput
                  id="studio-quick-pin"
                  label="Enter Manager Quick PIN"
                  toggleLabel="Manager Quick PIN"
                  inputMode="numeric"
                  required
                  minLength={4}
                  value={quickPin}
                  onChange={(e) => setQuickPin(e.target.value)}
                  placeholder="••••"
                  className="w-full px-3 py-2.5 rounded border ctgm-surface text-base tracking-[0.35em] text-center font-mono-data"
                />
              </div>
              <button
                type="submit"
                disabled={pinLoading}
                className="w-full py-2.5 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {pinLoading ? 'Verifying...' : 'Unlock Manager Portal'}
              </button>
            </form>

            {/* Full Leadership Account Sign In */}
            <div className="ctgm-surface border rounded p-7 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                  Role-Based Leadership Account
                </div>
                <h2 className="font-serif-editorial text-3xl font-semibold">Leadership Email Login</h2>
                <p className="text-xs ctgm-muted leading-relaxed">
                  {user
                    ? `Currently signed in as ${user.full_name} (${user.email}) — Ordinary Member. If a Manager just assigned you section responsibilities, click Refresh Permissions below or sign out to switch accounts.`
                    : 'Sign in with your personal registered Gmail / Leadership account to load your latest section permissions directly from Neon.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 pt-2">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => refresh()}
                      className="px-4 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                      Refresh My Permissions
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await signOut();
                        setAuthOpen(true);
                      }}
                      className="px-4 py-2.5 rounded border ctgm-surface text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                      Sign Out &amp; Switch Account
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
                  >
                    Leadership Sign In / Register
                  </button>
                )}
                <Link
                  href="/"
                  className="px-5 py-2.5 rounded border ctgm-surface text-xs font-semibold uppercase tracking-wider"
                >
                  Public Website
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="border-b pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--ctgm-border)' }}>
              <div>
                <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                  Private Leadership & Manager Studio · {ROLE_LABELS[user!.role]}
                </div>
                <h1 className="font-serif-editorial text-3xl font-semibold mt-0.5">
                  Ministry Administration Dashboard
                </h1>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => refresh()}
                  className="px-3.5 py-2 rounded border ctgm-surface text-xs font-semibold cursor-pointer"
                >
                  Refresh Permissions
                </button>
                <Link href="/profile" className="px-3.5 py-2 rounded border ctgm-surface text-xs font-semibold">
                  Member Profile
                </Link>
                <Link href="/" className="px-3.5 py-2 rounded border ctgm-surface text-xs font-semibold">
                  Public Website
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  className="px-4 py-2 rounded border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                >
                  Sign Out / Lock Portal
                </button>
              </div>
            </div>

            {statusMsg && (
              <div
                className={`p-3 rounded border text-xs font-medium ${
                  statusMsg.startsWith('Error:') || statusMsg.toLowerCase().includes('failed') || statusMsg.toLowerCase().includes('not configured')
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'ctgm-surface-alt'
                }`}
              >
                {statusMsg}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <aside className="lg:col-span-3 ctgm-surface border rounded p-3 h-fit space-y-1">
                {visibleNav.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full text-left px-3 py-2 rounded text-xs font-medium cursor-pointer transition ${
                      tab === item.id ? 'ctgm-btn-primary font-semibold' : 'hover:underline'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </aside>

              <section className="lg:col-span-9 min-w-0">
                {(tab === 'org' || tab === 'theme' || tab === 'security') && (
                  <StudioOrgAndSecurity section={tab} onSaved={notify} />
                )}
                {tab === 'sections' && <StudioSectionVisibility onSaved={notify} />}
                {(tab === 'scriptures' || tab === 'events' || tab === 'attendance') && (
                  <StudioEventsAttendanceScriptures section={tab} onSaved={notify} />
                )}
                {(tab === 'finance' || tab === 'mpesa' || tab === 'impact' || tab === 'reports') && (
                  <StudioFinanceMpesaImpact section={tab} onSaved={notify} />
                )}
                {(tab === 'leaders' ||
                  tab === 'projects' ||
                  tab === 'moderation' ||
                  tab === 'users') && (
                  <StudioMinistryModeration section={tab} onSaved={notify} />
                )}
                {tab === 'minutes' && <StudioMinutes onSaved={notify} />}
                {tab === 'media' && <StudioMediaManager onSaved={notify} />}
                {tab === 'import' && <StudioExcelImport onSaved={notify} />}
                {tab === 'notifications' && <StudioNotifications onSaved={notify} />}
              </section>
            </div>
          </div>
        )}
      </main>

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
      <SiteFooter />
    </div>
  );
}
