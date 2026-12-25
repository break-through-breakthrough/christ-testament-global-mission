'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bell } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { usePortal } from '@/components/PortalContext';
import { getCloudinaryVideoThumbnailUrl, optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { formatEatDateTime } from '@/lib/event-status';
import { buildMediaSharePath } from '@/lib/site-config';

type UpdateTab =
  | 'all'
  | 'videos'
  | 'photos'
  | 'sermons'
  | 'announcements'
  | 'events'
  | 'scriptures'
  | 'testimonies'
  | 'projects'
  | 'reports';

interface UnifiedUpdate {
  id: string;
  kind: Exclude<UpdateTab, 'all'>;
  categoryLabel: string;
  title: string;
  description: string;
  dateIso: string;
  thumbnail?: string | null;
  href: string;
  ctaLabel: string;
}

const TABS: Array<{ key: UpdateTab; label: string }> = [
  { key: 'all', label: 'All Updates' },
  { key: 'videos', label: 'Videos' },
  { key: 'photos', label: 'Photos' },
  { key: 'sermons', label: 'Sermons' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'events', label: 'Events' },
  { key: 'scriptures', label: 'Scriptures' },
  { key: 'testimonies', label: 'Testimonies' },
  { key: 'projects', label: 'Projects' },
  { key: 'reports', label: 'Reports' },
];

export default function UpdatesPage() {
  const { media, mediaAlbums, sermons, updates, events, scriptures, projects, impactSummary } = usePortal();
  const impactRecords = impactSummary.records || [];
  const [tab, setTab] = useState<UpdateTab>('all');

  const allItems = useMemo<UnifiedUpdate[]>(() => {
    const list: UnifiedUpdate[] = [];

    for (const m of media) {
      if (m.media_type === 'video') {
        list.push({
          id: `video-${m.id}`,
          kind: 'videos',
          categoryLabel: 'New Video',
          title: m.title,
          description: m.caption || `Published ministry video (${m.category}).`,
          dateIso: m.media_date,
          thumbnail: optimizeCloudinaryUrl(m.thumbnail_url, { width: 480 }) || getCloudinaryVideoThumbnailUrl(m.media_url, 480),
          href: buildMediaSharePath('video', m.custom_slug || m.id),
          ctaLabel: 'Watch Now',
        });
      } else {
        list.push({
          id: `photo-${m.id}`,
          kind: 'photos',
          categoryLabel: 'New Photo',
          title: m.title,
          description: m.caption || `Published photograph (${m.category}).`,
          dateIso: m.media_date,
          thumbnail: optimizeCloudinaryUrl(m.media_url, { width: 480 }),
          href: buildMediaSharePath('photo', m.custom_slug || m.id),
          ctaLabel: 'View Photos',
        });
      }
    }

    for (const alb of mediaAlbums) {
      const cover = alb.cover_url || media.find((p) => p.album_id === alb.id)?.media_url;
      list.push({
        id: `album-${alb.id}`,
        kind: 'photos',
        categoryLabel: 'New Group Album',
        title: alb.title,
        description: alb.description || `Group photo album (${alb.category}).`,
        dateIso: alb.album_date,
        thumbnail: cover ? optimizeCloudinaryUrl(cover, { width: 480 }) : null,
        href: buildMediaSharePath('album', alb.custom_slug || alb.id),
        ctaLabel: 'View Photos',
      });
    }

    for (const s of sermons) {
      list.push({
        id: `sermon-${s.id}`,
        kind: 'sermons',
        categoryLabel: 'Sermon',
        title: s.title,
        description: s.description || `${s.preacher} · ${s.bible_reference || s.category}`,
        dateIso: s.sermon_date,
        thumbnail: '/icon-512.png',
        href: buildMediaSharePath('sermon', s.custom_slug || s.id),
        ctaLabel: 'Open Sermon',
      });
    }

    for (const u of updates) {
      const firstPhoto = Array.isArray(u.photos) && u.photos.length > 0 ? u.photos[0] : null;
      const thumb =
        optimizeCloudinaryUrl(u.thumbnail_url, { width: 480 }) ||
        (firstPhoto ? optimizeCloudinaryUrl(firstPhoto, { width: 480 }) : null) ||
        (u.video_url ? getCloudinaryVideoThumbnailUrl(u.video_url, 480) : null);
      list.push({
        id: `announcement-${u.id}`,
        kind: 'announcements',
        categoryLabel: u.category || 'Daily Post',
        title: u.title,
        description: u.body,
        dateIso: u.publish_at,
        thumbnail: thumb,
        href: `/updates/${encodeURIComponent(u.custom_slug || u.id)}`,
        ctaLabel: 'Open Post',
      });
    }

    for (const ev of events) {
      list.push({
        id: `event-${ev.id}`,
        kind: 'events',
        categoryLabel: ev.status === 'cancelled' ? 'Cancelled Event' : 'Event',
        title: ev.title,
        description: ev.description || `${ev.venue} · ${ev.event_date}`,
        dateIso: ev.event_date,
        thumbnail: ev.poster_url ? optimizeCloudinaryUrl(ev.poster_url, { width: 480 }) : null,
        href: '/events',
        ctaLabel: 'View Event',
      });
    }

    for (const sc of scriptures) {
      list.push({
        id: `scripture-${sc.id}`,
        kind: 'scriptures',
        categoryLabel: 'Daily Scripture',
        title: `${sc.bible_book} ${sc.chapter_verse}`,
        description: sc.reflection || sc.scripture_text,
        dateIso: sc.scripture_date,
        thumbnail: null,
        href: '/scriptures',
        ctaLabel: 'Read Scripture',
      });
    }

    for (const rec of impactRecords) {
      const isTestimony = rec.record_type === 'testimony';
      list.push({
        id: `impact-${rec.id}`,
        kind: isTestimony ? 'testimonies' : 'reports',
        categoryLabel: isTestimony ? 'Testimony' : 'Mission Report',
        title: rec.title || `${rec.record_type} — ${rec.location}`,
        description: rec.description || `${rec.location} · ${rec.count} recorded`,
        dateIso: rec.record_date,
        thumbnail: rec.photos?.[0] ? optimizeCloudinaryUrl(rec.photos[0], { width: 480 }) : null,
        href: '/ministry?tab=impact',
        ctaLabel: 'View Now',
      });
    }

    for (const p of projects) {
      list.push({
        id: `project-${p.id}`,
        kind: 'projects',
        categoryLabel: 'Project Update',
        title: p.name,
        description: p.description || `${p.location || 'CTGM'} · ${p.status}`,
        dateIso: p.start_date || new Date().toISOString().slice(0, 10),
        thumbnail: p.photos?.[0] ? optimizeCloudinaryUrl(p.photos[0], { width: 480 }) : null,
        href: '/ministry?tab=projects',
        ctaLabel: 'View Project',
      });
    }

    return list.sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''));
  }, [media, mediaAlbums, sermons, updates, events, scriptures, projects, impactRecords]);

  const filtered = tab === 'all' ? allItems : allItems.filter((i) => i.kind === tab);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <Breadcrumbs items={[{ label: 'Updates & Notifications' }]} backHref="/" backLabel="Home" />

        <div className="border-b pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold flex items-center gap-1.5" style={{ color: 'var(--ctgm-secondary)' }}>
              <Bell className="w-3.5 h-3.5" /> Latest Ministry Activity
            </div>
            <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
              CTGM Updates Feed
            </h1>
            <p className="text-sm ctgm-muted mt-1">
              Discover newly published videos, photos, albums, sermons, events, announcements, scriptures, testimonies, projects, and reports (EAT).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3.5 py-2 rounded border text-xs font-semibold cursor-pointer ${
                tab === t.key ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface ctgm-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {filtered.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((item) => (
              <article key={item.id} className="ctgm-surface border rounded-lg overflow-hidden flex flex-col justify-between">
                <div>
                  {item.thumbnail && (
                    <img src={item.thumbnail} alt={item.title} className="w-full h-44 object-cover border-b" style={{ borderColor: 'var(--ctgm-border)' }} />
                  )}
                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                        {item.categoryLabel}
                      </span>
                      <span className="font-mono-data ctgm-muted">
                        {item.dateIso.length > 10 ? formatEatDateTime(item.dateIso) : `${item.dateIso} (EAT)`}
                      </span>
                    </div>
                    <h2 className="font-serif-editorial text-xl font-semibold">{item.title}</h2>
                    <p className="text-xs ctgm-muted line-clamp-3">{item.description}</p>
                  </div>
                </div>
                <div className="px-5 pb-5">
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded ctgm-btn-primary text-xs font-semibold"
                  >
                    {item.ctaLabel} <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="ctgm-surface border rounded p-10 text-center text-sm ctgm-muted">
            No updates published in this category yet.
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
