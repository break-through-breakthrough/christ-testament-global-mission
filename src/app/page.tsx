'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Calendar, HeartHandshake, Users, Video, Image as ImageIcon, UserPlus, LogIn } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { AuthDialog } from '@/components/AuthDialog';
import { usePortal } from '@/components/PortalContext';
import { formatKES } from '@/lib/defaults';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { getNairobiToday } from '@/lib/daily-cycle';
import { isFinanceOfficer } from '@/lib/permissions';

export default function HomePage() {
  const {
    loading,
    user,
    organization,
    scriptures,
    events,
    updates,
    sermons,
    leaders,
    projects,
    media,
    impactSummary,
    memberStats,
  } = usePortal();
  const [authDialogMode, setAuthDialogMode] = useState<'signin' | 'register' | null>(null);

  const canSeeFinance = isFinanceOfficer(user);
  const today = getNairobiToday();
  const dailyScripture =
    scriptures.find((s) => s.scripture_date === today) || scriptures[0] || null;
  const todaysSermons = sermons.filter((s) => s.sermon_date <= today);
  const orderedSermons = todaysSermons.length > 0 ? todaysSermons : sermons;
  const upcomingEvents = events.filter((e) => e.status === 'upcoming').slice(0, 3);
  const topLeaders = leaders.slice(0, 3);
  const featuredProjects = projects.slice(0, 2);
  const photos = media.filter((m) => m.media_type === 'image' && m.is_published).slice(0, 4);
  const videos = media.filter((m) => m.media_type === 'video').slice(0, 2);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* 1. Dignified Editorial Welcome Section */}
        <section
          className="text-white border-b border-white/10 landscape-compact"
          style={{ backgroundColor: 'var(--ctgm-nav)' }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="max-w-4xl space-y-6">
              <div className="text-xs uppercase tracking-[0.2em] text-[#C6A464] font-semibold">
                {organization.name}
              </div>
              <h1 className="font-serif-editorial text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.12] tracking-tight">
                Proclaiming Christ with Integrity, Reverence, and Global Purpose.
              </h1>
              <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
                {organization.motto}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/scriptures"
                  className="px-5 py-2.5 rounded text-xs font-semibold uppercase tracking-wider transition"
                  style={{ backgroundColor: 'var(--ctgm-accent)', color: '#ffffff' }}
                >
                  Today’s Scripture
                </Link>
                <Link
                  href="/events"
                  className="px-5 py-2.5 rounded border border-white/25 text-xs font-semibold uppercase tracking-wider text-white hover:bg-white/10 transition"
                >
                  Upcoming Meetings
                </Link>
                <Link
                  href="/giving"
                  className="px-5 py-2.5 rounded border border-white/25 text-xs font-semibold uppercase tracking-wider text-white hover:bg-white/10 transition"
                >
                  Support Missions
                </Link>
                {!loading && !user && (
                  <button
                    type="button"
                    onClick={() => setAuthDialogMode('register')}
                    className="px-5 py-2.5 rounded border border-[#C6A464] text-xs font-semibold uppercase tracking-wider text-[#F4DDA8] hover:bg-white/10 transition cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Register for Free
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 1b. Public Welcome Message — Shown ONLY before login based on live Neon Auth/session */}
        {!loading && !user && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-2">
            <div
              className="ctgm-surface border rounded-lg p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              style={{ borderColor: 'var(--ctgm-border)' }}
            >
              <div className="max-w-3xl space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                  Free Membership · Open to Everyone
                </div>
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold">
                  Welcome to Christ Testament Global Mission!
                </h2>
                <p className="text-sm ctgm-muted leading-relaxed">
                  You are welcome here. Join our growing family of believers and stay connected with God&apos;s Word,
                  fellowship, missions, prayer meetings and ministry updates.
                </p>
                <p className="text-sm leading-relaxed">
                  Create your free account today. Registration is completely FREE — no subscription fees, no joining
                  charges and no hidden costs. Register today and remain connected with the mission!
                </p>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 min-w-[230px]">
                <button
                  type="button"
                  onClick={() => setAuthDialogMode('register')}
                  className="px-5 py-3 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" /> Register for Free
                </button>
                <button
                  type="button"
                  onClick={() => setAuthDialogMode('signin')}
                  className="px-5 py-3 rounded border text-xs font-semibold uppercase tracking-wider cursor-pointer inline-flex items-center justify-center gap-2 hover:opacity-85"
                  style={{ borderColor: 'var(--ctgm-border)' }}
                >
                  <LogIn className="w-4 h-4" /> Login to Your Account
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 2. Vision & Mission */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 border-b" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="ctgm-surface border rounded p-7 space-y-2.5">
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Our Vision
              </div>
              <h2 className="font-serif-editorial text-2xl font-semibold">Called to Transform Nations</h2>
              <p className="text-sm ctgm-muted leading-relaxed">{organization.vision}</p>
            </div>
            <div className="ctgm-surface border rounded p-7 space-y-2.5">
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Our Mission
              </div>
              <h2 className="font-serif-editorial text-2xl font-semibold">Word, Discipleship & Compassion</h2>
              <p className="text-sm ctgm-muted leading-relaxed">{organization.mission}</p>
            </div>
          </div>
        </section>

        {/* 3. Daily Scripture Band */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 border-b" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="ctgm-surface border rounded p-7 sm:p-10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                <BookOpen className="w-4 h-4" />
                Daily Scripture
              </div>
              <Link
                href="/scriptures"
                className="text-xs font-semibold inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--ctgm-primary)' }}
              >
                Explore All Translations <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {dailyScripture ? (
              <div className="space-y-3">
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold">
                  {dailyScripture.bible_book} {dailyScripture.chapter_verse}{' '}
                  <span className="text-base font-normal ctgm-muted">({dailyScripture.translation})</span>
                </h2>
                <blockquote className="font-serif-editorial italic text-xl sm:text-2xl leading-relaxed border-l-2 pl-5" style={{ borderColor: 'var(--ctgm-secondary)' }}>
                  “{dailyScripture.scripture_text}”
                </blockquote>
                {dailyScripture.reflection && (
                  <p className="text-sm ctgm-muted max-w-3xl">{dailyScripture.reflection}</p>
                )}
                {(dailyScripture.prayer_title ||
                  dailyScripture.prayer_text ||
                  (Array.isArray(dailyScripture.prayer_points) && dailyScripture.prayer_points.length > 0)) && (
                  <div className="ctgm-surface-alt border rounded p-4 space-y-2 mt-3">
                    <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                      {dailyScripture.prayer_title || 'Daily Prayer'}
                    </div>
                    {Array.isArray(dailyScripture.prayer_points) && dailyScripture.prayer_points.length > 0 && (
                      <ul className="list-disc pl-5 space-y-1 text-xs">
                        {dailyScripture.prayer_points.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    )}
                    {dailyScripture.prayer_text && (
                      <p className="text-sm leading-relaxed whitespace-pre-line">{dailyScripture.prayer_text}</p>
                    )}
                    {dailyScripture.contributor_name && (
                      <div className="text-[11px] ctgm-muted">— {dailyScripture.contributor_name}</div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm ctgm-muted">
                No daily scripture published yet. Administrators can schedule daily scriptures and translations in the Leadership Studio.
              </p>
            )}
          </div>
        </section>

        {/* 4. Upcoming Events */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 border-b" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Ministry Calendar
              </div>
              <h2 className="font-serif-editorial text-3xl font-semibold mt-0.5">Upcoming Events & Convocations</h2>
            </div>
            <Link href="/events" className="text-xs font-semibold inline-flex items-center gap-1 hover:underline">
              All Events <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {upcomingEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {upcomingEvents.map((ev) => (
                <Link
                  key={ev.id}
                  href="/events"
                  className="ctgm-surface border rounded overflow-hidden hover:shadow-md transition flex flex-col"
                >
                  {ev.poster_url ? (
                    <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                      <img
                        src={optimizeCloudinaryUrl(ev.poster_url, { width: 800 })}
                        alt={`${ev.title} Poster`}
                        style={{ objectPosition: ev.poster_position || 'center center' }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="h-32 ctgm-surface-alt border-b flex items-center justify-center text-xs ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
                      <Calendar className="w-4 h-4 mr-1.5" /> Event Poster Slot
                    </div>
                  )}
                  <div className="p-5 space-y-1.5 flex-1">
                    <div className="text-xs font-mono-data ctgm-muted">
                      {ev.event_date} {ev.start_time ? `· ${ev.start_time}` : ''}
                    </div>
                    <h3 className="font-serif-editorial text-xl font-semibold">{ev.title}</h3>
                    <p className="text-xs ctgm-muted">{ev.venue}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="ctgm-surface border rounded p-6 text-sm ctgm-muted">
              Upcoming events and crusade posters published in Leadership Studio will appear here.
            </div>
          )}
        </section>

        {/* 5. Updates & Featured Sermons */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 border-b" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-editorial text-2xl font-semibold">Ministry Updates</h2>
                <Link href="/sermons" className="text-xs font-semibold hover:underline">All Updates</Link>
              </div>
              {updates.length > 0 ? (
                <div className="space-y-3">
                  {updates.slice(0, 3).map((u) => (
                    <div key={u.id} className="ctgm-surface border rounded p-4 space-y-1">
                      <div className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                        {u.category}
                      </div>
                      <h3 className="font-semibold text-sm">{u.title}</h3>
                      <p className="text-xs ctgm-muted line-clamp-2">{u.body}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ctgm-surface border rounded p-5 text-xs ctgm-muted">
                  Official ministry notices and conference announcements will appear here once published.
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-editorial text-2xl font-semibold">Featured Sermons</h2>
                <Link href="/sermons" className="text-xs font-semibold hover:underline">Sermon Library</Link>
              </div>
              {orderedSermons.length > 0 ? (
                <div className="space-y-3">
                  {orderedSermons.slice(0, 3).map((s) => (
                    <div key={s.id} className="ctgm-surface border rounded p-4 space-y-1">
                      <div className="text-[11px] font-mono-data ctgm-muted">
                        {s.sermon_date} · {s.bible_reference || s.category}
                      </div>
                      <h3 className="font-semibold text-sm">{s.title}</h3>
                      <p className="text-xs ctgm-muted">{s.preacher}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ctgm-surface border rounded p-5 text-xs ctgm-muted">
                  Sermon teachings, audio, and YouTube/Facebook video links will appear here once added.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 6. Leadership, Ministry Projects & Media Highlights */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 border-b space-y-12" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Leadership Intro */}
            <div className="ctgm-surface border rounded p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                <Users className="w-4 h-4" /> Leadership Directory
              </div>
              <h3 className="font-serif-editorial text-2xl font-semibold">Servant Leadership</h3>
              {topLeaders.length > 0 ? (
                <ul className="space-y-2 text-xs">
                  {topLeaders.map((l) => (
                    <li key={l.id} className="border-b pb-2 last:border-0" style={{ borderColor: 'var(--ctgm-border)' }}>
                      <div className="font-semibold">{l.full_name}</div>
                      <div className="ctgm-muted">{l.official_position} · {l.department}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs ctgm-muted">Leadership hierarchy and ministry dockets can be published in Leadership Studio.</p>
              )}
              <Link href="/ministry" className="inline-flex items-center gap-1 text-xs font-semibold hover:underline">
                View Hierarchy <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Ministry Projects (Public details without financial figures) */}
            <div className="ctgm-surface border rounded p-6 space-y-3">
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Missions &amp; Outreach
              </div>
              <h3 className="font-serif-editorial text-2xl font-semibold">Ministry Projects</h3>
              {featuredProjects.length > 0 ? (
                <div className="space-y-2.5 text-xs">
                  {featuredProjects.map((p) => (
                    <div key={p.id} className="ctgm-surface-alt border rounded p-3">
                      <div className="font-semibold">{p.name}</div>
                      <div className="ctgm-muted mt-0.5">
                        {p.location || 'Ministry Initiative'} · {p.status.toUpperCase()}
                      </div>
                      {canSeeFinance && (
                        <div className="ctgm-muted font-mono-data mt-1">
                          Raised {formatKES(p.raised_kes)} / Budget {formatKES(p.budget_kes)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs ctgm-muted">Active mission &amp; outreach projects and their impact appear here.</p>
              )}
              <Link href="/ministry" className="inline-flex items-center gap-1 text-xs font-semibold hover:underline">
                Explore Projects <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* Photo & Video Highlights */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="ctgm-surface border rounded p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                  <ImageIcon className="w-4 h-4" /> Photo Gallery
                </span>
                <Link href="/media" className="text-xs font-semibold hover:underline">Open Gallery</Link>
              </div>
              {photos.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {photos.map((ph) => (
                    <img key={ph.id} src={optimizeCloudinaryUrl(ph.media_url, { width: 640 })} alt={ph.title} className="w-full h-28 object-cover rounded border" />
                  ))}
                </div>
              ) : (
                <p className="text-xs ctgm-muted">Ministry photographs from conferences, evangelism, and baptisms will appear here.</p>
              )}
            </div>

            <div className="ctgm-surface border rounded p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                  <Video className="w-4 h-4" /> Video Platforms
                </span>
                <Link href="/media" className="text-xs font-semibold hover:underline">Watch Videos</Link>
              </div>
              {videos.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {videos.map((v) => (
                    <a key={v.id} href={v.media_url} target="_blank" rel="noreferrer" className="block ctgm-surface-alt border rounded p-3 hover:underline">
                      <div className="font-semibold">{v.title}</div>
                      <div className="ctgm-muted">{v.platform || 'Video'} · {v.media_date}</div>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs ctgm-muted">Official YouTube and Facebook video links can be added in Leadership Studio.</p>
              )}
            </div>
          </div>
        </section>

        {/* 7. Verified Ministry Impact (Placed below core content) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14">
          <div className="ctgm-surface border rounded p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Verified Ministry Impact
              </div>
              <Link href="/impact" className="text-xs font-semibold hover:underline">
                View Full Report
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <div className="ctgm-surface-alt border rounded p-4">
                <div className="text-3xl font-serif-editorial font-semibold">
                  {impactSummary.soulsSaved.toLocaleString()}
                </div>
                <div className="text-xs ctgm-muted mt-1">Souls Saved</div>
              </div>
              <div className="ctgm-surface-alt border rounded p-4">
                <div className="text-3xl font-serif-editorial font-semibold">
                  {impactSummary.baptisms.toLocaleString()}
                </div>
                <div className="text-xs ctgm-muted mt-1">Water Baptisms</div>
              </div>
              <div className="ctgm-surface-alt border rounded p-4">
                <div className="text-3xl font-serif-editorial font-semibold">
                  {impactSummary.totalAttendance.toLocaleString()}
                </div>
                <div className="text-xs ctgm-muted mt-1">Recorded Attendance</div>
              </div>
              <div className="ctgm-surface-alt border rounded p-4">
                <div className="text-3xl font-serif-editorial font-semibold">
                  {memberStats.totalMembers.toLocaleString()}
                </div>
                <div className="text-xs ctgm-muted mt-1">Registered Members</div>
              </div>
              <div className="ctgm-surface-alt border rounded p-4 col-span-2 sm:col-span-1">
                <div className="text-3xl font-serif-editorial font-semibold">
                  {memberStats.loggedInMembers.toLocaleString()}
                </div>
                <div className="text-xs ctgm-muted mt-1">Members Logged In</div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. Giving & Prayer Request Invitations */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="ctgm-surface border rounded p-7 space-y-3">
              <div className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                <HeartHandshake className="w-4 h-4" /> Stewardship & Giving
              </div>
              <h2 className="font-serif-editorial text-2xl font-semibold">Partner in the Gospel</h2>
              <p className="text-sm ctgm-muted">
                Support evangelism, mission crusades, and community outreach through verified M-Pesa Paybill, Till, and Treasurer stewardship channels.
              </p>
              <Link
                href="/giving"
                className="inline-block px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider"
              >
                Go to Giving Portal
              </Link>
            </div>

            <div className="ctgm-surface border rounded p-7 space-y-3">
              <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                Pastoral Care & Intercession
              </div>
              <h2 className="font-serif-editorial text-2xl font-semibold">Submit a Prayer Request</h2>
              <p className="text-sm ctgm-muted">
                Share your prayer need confidentially with our authorized pastoral prayer team or approve it for fellowship prayer.
              </p>
              <Link
                href="/about#prayer"
                className="inline-block px-5 py-2.5 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider"
              >
                Request Prayer
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <AuthDialog
        open={authDialogMode !== null}
        onClose={() => setAuthDialogMode(null)}
        defaultMode={authDialogMode || 'signin'}
      />
    </div>
  );
}
