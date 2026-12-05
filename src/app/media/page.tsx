'use client';

import React, { useMemo, useState } from 'react';
import { Search, ExternalLink, X, BookmarkPlus } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { usePortal } from '@/components/PortalContext';
import { CommentsSection } from '@/components/CommentsSection';

const MEDIA_CATEGORIES = [
  'All',
  'Conferences',
  'Evangelism',
  'Worship',
  'Baptisms',
  'Prayer meetings',
  'Projects',
  'Church activities',
];

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      return `https://www.youtube.com/embed/${u.pathname.slice(1)}`;
    }
    const v = u.searchParams.get('v');
    if (v) return `https://www.youtube.com/embed/${v}`;
    if (u.pathname.includes('/embed/')) return url;
    return null;
  } catch {
    return null;
  }
}

export default function MediaPage() {
  const { sermons, media, updates, organization, user } = usePortal();
  const [tab, setTab] = useState<'sermons' | 'photos' | 'videos' | 'updates'>('sermons');
  const [sermonSearch, setSermonSearch] = useState('');
  const [sermonCat, setSermonCat] = useState('All');
  const [photoCat, setPhotoCat] = useState('All');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [noteNotice, setNoteNotice] = useState('');

  const sermonCategories = useMemo(
    () => ['All', ...Array.from(new Set(sermons.map((s) => s.category).filter(Boolean)))],
    [sermons]
  );

  const filteredSermons = sermons.filter((s) => {
    const matchCat = sermonCat === 'All' || s.category === sermonCat;
    const q = sermonSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.preacher.toLowerCase().includes(q) ||
      (s.bible_reference || '').toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const photos = media.filter(
    (m) => m.media_type === 'image' && (photoCat === 'All' || m.category === photoCat)
  );
  const videos = media.filter((m) => m.media_type === 'video');

  const saveSermonToNotes = async (s: (typeof sermons)[number]) => {
    if (!user) {
      setNoteNotice('Sign in to save sermon notes to your private My Notes.');
      return;
    }
    const res = await fetch('/api/public/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'note',
        title: `Sermon: ${s.title}`,
        scripture_reference: s.bible_reference || '',
        category: 'Sermon Notes',
        content: `Preacher: ${s.preacher}\nDate: ${s.sermon_date}\n\n${s.description || ''}\n\n${s.sermon_notes || ''}`,
      }),
    });
    setNoteNotice(res.ok ? `Saved "${s.title}" to My Notes.` : 'Unable to save note.');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-6" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              Word, Media & Official Channels
            </div>
            <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
              Sermons, Media Gallery & Ministry Updates
            </h1>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {organization.social_links.youtube && (
              <a href={organization.social_links.youtube} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded border ctgm-surface font-semibold hover:underline">
                YouTube Channel
              </a>
            )}
            {organization.social_links.facebook && (
              <a href={organization.social_links.facebook} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded border ctgm-surface font-semibold hover:underline">
                Facebook Page
              </a>
            )}
            {organization.social_links.whatsapp_channel && (
              <a href={organization.social_links.whatsapp_channel} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded ctgm-btn-accent font-semibold">
                Join WhatsApp Channel
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {[
            { id: 'sermons', label: `Sermons (${sermons.length})` },
            { id: 'photos', label: 'Photo Gallery' },
            { id: 'videos', label: `Videos (${videos.length})` },
            { id: 'updates', label: `Updates & Notices (${updates.length})` },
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

        {noteNotice && <div className="p-3 rounded border ctgm-surface-alt text-xs">{noteNotice}</div>}

        {/* SERMONS */}
        {tab === 'sermons' && (
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row gap-3 justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-2.5 ctgm-muted" />
                <input
                  type="text"
                  value={sermonSearch}
                  onChange={(e) => setSermonSearch(e.target.value)}
                  placeholder="Search sermon title, preacher, or scripture..."
                  className="w-full pl-9 pr-3 py-2 rounded border ctgm-surface text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {sermonCategories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSermonCat(c)}
                    className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                      sermonCat === c ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              {filteredSermons.map((s) => (
                <article key={s.id} className="ctgm-surface border rounded p-6 space-y-4">
                  <div className="flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono-data ctgm-muted">
                        {s.sermon_date} · {s.category} {s.bible_reference ? `· ${s.bible_reference}` : ''}
                      </div>
                      <h2 className="font-serif-editorial text-2xl font-semibold mt-0.5">{s.title}</h2>
                      <div className="text-xs ctgm-muted">Preacher: {s.preacher}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveSermonToNotes(s)}
                      className="px-3 py-1.5 rounded border ctgm-surface-alt text-xs font-semibold inline-flex items-center gap-1.5 h-fit cursor-pointer"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" /> Save to My Notes
                    </button>
                  </div>

                  {s.description && <p className="text-sm leading-relaxed">{s.description}</p>}
                  {s.sermon_notes && (
                    <div className="ctgm-surface-alt border rounded p-4 text-xs whitespace-pre-line">
                      {s.sermon_notes}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 text-xs">
                    {s.youtube_url && (
                      <a href={s.youtube_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline font-semibold">
                        Watch on YouTube <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {s.facebook_url && (
                      <a href={s.facebook_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline font-semibold">
                        Watch on Facebook <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {s.audio_url && (
                      <a href={s.audio_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline font-semibold">
                        Listen Audio <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <CommentsSection targetType="sermon" targetId={s.id} />
                </article>
              ))}
              {filteredSermons.length === 0 && (
                <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                  No sermons published yet. Administrators can publish sermons in Leadership Studio.
                </div>
              )}
            </div>
          </section>
        )}

        {/* PHOTO GALLERY */}
        {tab === 'photos' && (
          <section className="space-y-5">
            <div className="flex flex-wrap gap-1.5">
              {MEDIA_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPhotoCat(c)}
                  className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                    photoCat === c ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {photos.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {photos.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setLightboxUrl(p.media_url)}
                    className="ctgm-surface border rounded overflow-hidden cursor-pointer hover:shadow-md transition"
                  >
                    <img src={p.media_url} alt={p.title} className="w-full h-56 object-cover" />
                    <div className="p-4 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ctgm-secondary)' }}>
                        {p.category} · {p.media_date}
                      </div>
                      <div className="font-semibold text-sm">{p.title}</div>
                      {p.caption && <p className="text-xs ctgm-muted">{p.caption}</p>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No photographs in this category yet.
              </div>
            )}
          </section>
        )}

        {/* VIDEOS */}
        {tab === 'videos' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {videos.length > 0 ? (
              videos.map((v) => {
                const ytEmbed = getYouTubeEmbedUrl(v.media_url);
                return (
                  <div key={v.id} className="ctgm-surface border rounded overflow-hidden p-5 space-y-3">
                    {ytEmbed ? (
                      <div className="aspect-video rounded overflow-hidden bg-black">
                        <iframe
                          src={ytEmbed}
                          title={v.title}
                          className="w-full h-full"
                          allowFullScreen
                        />
                      </div>
                    ) : null}
                    <div className="text-xs font-mono-data ctgm-muted">
                      {v.platform || 'Video'} · {v.category} · {v.media_date}
                    </div>
                    <h3 className="font-serif-editorial text-xl font-semibold">{v.title}</h3>
                    {v.caption && <p className="text-xs ctgm-muted">{v.caption}</p>}
                    <a
                      href={v.media_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold underline"
                    >
                      Open on {v.platform || 'Platform'} <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                );
              })
            ) : (
              <div className="md:col-span-2 ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No videos linked yet. Add official YouTube and Facebook video links in Leadership Studio.
              </div>
            )}
          </section>
        )}

        {/* UPDATES */}
        {tab === 'updates' && (
          <section className="space-y-6">
            {updates.length > 0 ? (
              updates.map((u) => (
                <article key={u.id} className="ctgm-surface border rounded p-6 space-y-3">
                  <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                    {u.category} · {new Date(u.publish_at).toLocaleDateString()}
                  </div>
                  <h2 className="font-serif-editorial text-2xl font-semibold">{u.title}</h2>
                  <p className="text-sm leading-relaxed whitespace-pre-line">{u.body}</p>
                  <CommentsSection targetType="update" targetId={u.id} />
                </article>
              ))
            ) : (
              <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No ministry updates published yet.
              </div>
            )}
          </section>
        )}
      </main>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img src={lightboxUrl} alt="Gallery preview" className="max-h-[85vh] max-w-full rounded" />
        </div>
      )}

      <SiteFooter />
    </div>
  );
}
