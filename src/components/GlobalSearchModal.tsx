'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  BookOpen,
  Calendar,
  Film,
  FolderKanban,
  Image as ImageIcon,
  Search,
  Video,
  X,
} from 'lucide-react';
import { usePortal } from './PortalContext';

interface SearchEntry {
  id: string;
  kind: 'Sermon' | 'Video' | 'Photograph' | 'Album' | 'Event' | 'Scripture' | 'Project' | 'Announcement';
  title: string;
  subtitle: string;
  href: string;
}

export function GlobalSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { sermons, media, mediaAlbums, events, scriptures, projects, updates } = usePortal();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | SearchEntry['kind']>('All');

  useEffect(() => {
    if (!open) {
      setQuery('');
      setTypeFilter('All');
    }
  }, [open]);

  const allEntries = useMemo<SearchEntry[]>(() => {
    const out: SearchEntry[] = [];

    for (const s of sermons) {
      out.push({
        id: `ser-${s.id}`,
        kind: 'Sermon',
        title: s.title,
        subtitle: `${s.preacher} · ${s.bible_reference || s.category} · ${s.sermon_date}`,
        href: '/sermons',
      });
    }

    for (const m of media) {
      if (m.media_type === 'video') {
        out.push({
          id: `vid-${m.id}`,
          kind: 'Video',
          title: m.title,
          subtitle: `${m.category} · ${m.media_date}${m.caption ? ` — ${m.caption}` : ''}`,
          href: `/media/video/${m.id}`,
        });
      } else {
        out.push({
          id: `img-${m.id}`,
          kind: 'Photograph',
          title: m.title,
          subtitle: `${m.category} · ${m.media_date}`,
          href: m.album_id ? `/media/album/${m.album_id}` : '/media',
        });
      }
    }

    for (const alb of mediaAlbums) {
      out.push({
        id: `alb-${alb.id}`,
        kind: 'Album',
        title: alb.title,
        subtitle: `${alb.category} · ${alb.album_date}`,
        href: `/media/album/${alb.id}`,
      });
    }

    for (const ev of events) {
      out.push({
        id: `ev-${ev.id}`,
        kind: 'Event',
        title: ev.title,
        subtitle: `${ev.event_date} · ${ev.venue}${ev.main_speaker ? ` · ${ev.main_speaker}` : ''}`,
        href: '/events',
      });
    }

    for (const sc of scriptures) {
      out.push({
        id: `sc-${sc.id}`,
        kind: 'Scripture',
        title: `${sc.bible_book} ${sc.chapter_verse} (${sc.translation})`,
        subtitle: sc.scripture_text.slice(0, 100),
        href: '/scriptures',
      });
    }

    for (const pr of projects) {
      out.push({
        id: `pr-${pr.id}`,
        kind: 'Project',
        title: pr.name,
        subtitle: `${pr.location || 'Ministry Initiative'} · ${pr.status}`,
        href: '/ministry?tab=projects',
      });
    }

    for (const upd of updates) {
      out.push({
        id: `upd-${upd.id}`,
        kind: 'Announcement',
        title: upd.title,
        subtitle: `${upd.category} · ${upd.body.slice(0, 90)}`,
        href: '/sermons',
      });
    }

    return out;
  }, [sermons, media, mediaAlbums, events, scriptures, projects, updates]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries
      .filter((item) => {
        if (typeFilter !== 'All' && item.kind !== typeFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.kind.toLowerCase().includes(q)
        );
      })
      .slice(0, 28);
  }, [allEntries, query, typeFilter]);

  if (!open) return null;

  const iconFor = (kind: SearchEntry['kind']) => {
    switch (kind) {
      case 'Sermon':
        return <BookOpen className="w-4 h-4 shrink-0 text-[#8B6F3E]" />;
      case 'Video':
        return <Video className="w-4 h-4 shrink-0 text-[#8B6F3E]" />;
      case 'Photograph':
      case 'Album':
        return <ImageIcon className="w-4 h-4 shrink-0 text-[#8B6F3E]" />;
      case 'Event':
        return <Calendar className="w-4 h-4 shrink-0 text-[#8B6F3E]" />;
      case 'Project':
        return <FolderKanban className="w-4 h-4 shrink-0 text-[#8B6F3E]" />;
      case 'Announcement':
        return <Bell className="w-4 h-4 shrink-0 text-[#8B6F3E]" />;
      default:
        return <Film className="w-4 h-4 shrink-0 text-[#8B6F3E]" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-start justify-center p-4 pt-12 sm:pt-20 no-print"
      onClick={onClose}
    >
      <div
        className="ctgm-surface border rounded-lg w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b flex items-center gap-2.5" style={{ borderColor: 'var(--ctgm-border)' }}>
          <Search className="w-4 h-4 ctgm-muted shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sermons, videos, photos, events, scriptures, projects, updates..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <button type="button" onClick={onClose} aria-label="Close search" className="p-1 rounded hover:opacity-75 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2 border-b flex flex-wrap gap-1.5 text-[11px] font-semibold ctgm-surface-alt" style={{ borderColor: 'var(--ctgm-border)' }}>
          {(['All', 'Sermon', 'Video', 'Photograph', 'Album', 'Event', 'Scripture', 'Project', 'Announcement'] as const).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTypeFilter(cat)}
                className={`px-2.5 py-1 rounded border cursor-pointer ${
                  typeFilter === cat ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                }`}
              >
                {cat}
              </button>
            )
          )}
        </div>

        <div className="overflow-y-auto divide-y p-2" style={{ borderColor: 'var(--ctgm-border)' }}>
          {results.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              onClick={onClose}
              className="flex items-start gap-3 p-3 rounded hover:bg-black/5 transition"
            >
              <div className="mt-0.5">{iconFor(item.kind)}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm truncate">{item.title}</span>
                  <span className="text-[10px] uppercase font-mono-data px-2 py-0.5 rounded border ctgm-surface-alt shrink-0">
                    {item.kind}
                  </span>
                </div>
                <p className="text-xs ctgm-muted line-clamp-1 mt-0.5">{item.subtitle}</p>
              </div>
            </Link>
          ))}
          {results.length === 0 && (
            <div className="py-10 text-center text-xs ctgm-muted">
              No matching sermons, videos, photos, events, scriptures, projects, or updates found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
