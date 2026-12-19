'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Check, Share2, BookmarkPlus, Search } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { usePortal } from '@/components/PortalContext';

export default function ScripturesPage() {
  const { scriptures, user } = usePortal();
  const [search, setSearch] = useState('');
  const [translationFilter, setTranslationFilter] = useState('ALL');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [noteStatus, setNoteStatus] = useState('');

  const translations = useMemo(
    () => ['ALL', ...Array.from(new Set(scriptures.map((s) => s.translation).filter(Boolean)))],
    [scriptures]
  );

  const filtered = useMemo(() => {
    return scriptures.filter((s) => {
      const matchLang = translationFilter === 'ALL' || s.translation === translationFilter;
      const q = search.trim().toLowerCase();
      const matchQuery =
        !q ||
        s.bible_book.toLowerCase().includes(q) ||
        s.chapter_verse.toLowerCase().includes(q) ||
        s.scripture_text.toLowerCase().includes(q) ||
        (s.reflection || '').toLowerCase().includes(q);
      return matchLang && matchQuery;
    });
  }, [scriptures, translationFilter, search]);

  const active = filtered[currentIdx] || filtered[0] || null;

  const handleCopy = async () => {
    if (!active) return;
    await navigator.clipboard?.writeText(
      `${active.bible_book} ${active.chapter_verse} (${active.translation}): "${active.scripture_text}"`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    if (!active) return;
    const text = `${active.bible_book} ${active.chapter_verse} (${active.translation}) — "${active.scripture_text}"`;
    if (navigator.share) {
      await navigator.share({ title: `${active.bible_book} ${active.chapter_verse}`, text }).catch(() => {});
    } else {
      await handleCopy();
    }
  };

  const handleSaveToNotes = async () => {
    if (!active) return;
    if (!user) {
      setNoteStatus('Please sign in first to save scriptures into your private My Notes.');
      return;
    }
    const res = await fetch('/api/public/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'note',
        title: `${active.bible_book} ${active.chapter_verse} (${active.translation})`,
        scripture_reference: `${active.bible_book} ${active.chapter_verse}`,
        category: 'Bible Study',
        content: `${active.scripture_text}\n\n${active.reflection || ''}`,
      }),
    });
    if (res.ok) {
      setNoteStatus('Saved to your private My Notes.');
    } else {
      setNoteStatus('Unable to save note.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <Breadcrumbs items={[{ label: 'Daily Scriptures & Prayers' }]} backHref="/" backLabel="Home" />
        <div className="border-b pb-6" style={{ borderColor: 'var(--ctgm-border)' }}>
          <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
            Word of God
          </div>
          <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
            Daily Scriptures & Translations
          </h1>
          <p className="text-sm ctgm-muted mt-1">
            Read scheduled daily scriptures, switch translations, search the archive, and save passages to your private study notes.
          </p>
        </div>

        {/* Search & Translation Filter */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-3 ctgm-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentIdx(0);
              }}
              placeholder="Search Bible book, reference, or verse..."
              className="w-full pl-9 pr-3 py-2 rounded border ctgm-surface text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {translations.map((tr) => (
              <button
                key={tr}
                type="button"
                onClick={() => {
                  setTranslationFilter(tr);
                  setCurrentIdx(0);
                }}
                className={`px-3 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                  translationFilter === tr ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                }`}
              >
                {tr}
              </button>
            ))}
          </div>
        </div>

        {active ? (
          <div className="ctgm-surface border rounded p-6 sm:p-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--ctgm-border)' }}>
              <div>
                <div className="text-xs font-mono-data ctgm-muted">
                  {active.scripture_date} · {active.translation}
                </div>
                <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold mt-0.5">
                  {active.bible_book} {active.chapter_verse}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIdx <= 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="p-2 rounded border ctgm-surface disabled:opacity-40 cursor-pointer"
                  title="Newer / Previous"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono-data ctgm-muted">
                  {currentIdx + 1} / {filtered.length}
                </span>
                <button
                  type="button"
                  disabled={currentIdx >= filtered.length - 1}
                  onClick={() => setCurrentIdx((i) => Math.min(filtered.length - 1, i + 1))}
                  className="p-2 rounded border ctgm-surface disabled:opacity-40 cursor-pointer"
                  title="Older / Next"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <blockquote
              className="font-serif-editorial italic text-2xl sm:text-3xl leading-relaxed border-l-2 pl-5"
              style={{ borderColor: 'var(--ctgm-secondary)' }}
            >
              “{active.scripture_text}”
            </blockquote>

            {active.reflection && (
              <div className="ctgm-surface-alt border rounded p-5 space-y-1">
                <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                  Daily Reflection
                </div>
                <p className="text-sm leading-relaxed">{active.reflection}</p>
              </div>
            )}

            {(active.prayer_title ||
              active.prayer_text ||
              (Array.isArray(active.prayer_points) && active.prayer_points.length > 0)) && (
              <div className="ctgm-surface-alt border rounded p-5 space-y-2.5">
                <div className="text-xs uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
                  {active.prayer_title || 'Daily Ministry Prayer'}
                </div>
                {Array.isArray(active.prayer_points) && active.prayer_points.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-xs">
                    {active.prayer_points.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                )}
                {active.prayer_text && (
                  <p className="text-sm leading-relaxed whitespace-pre-line">{active.prayer_text}</p>
                )}
                {active.contributor_name && (
                  <div className="text-[11px] ctgm-muted">— Contributed by {active.contributor_name}</div>
                )}
              </div>
            )}

            {active.copyright_notice && (
              <p className="text-[11px] ctgm-muted">{active.copyright_notice}</p>
            )}

            {noteStatus && (
              <div className="text-xs font-medium p-3 rounded ctgm-surface-alt border">{noteStatus}</div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: 'var(--ctgm-border)' }}>
              <button
                type="button"
                onClick={handleCopy}
                className="px-3.5 py-2 rounded border ctgm-surface text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Verse'}
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="px-3.5 py-2 rounded border ctgm-surface text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" /> Share
              </button>
              <button
                type="button"
                onClick={handleSaveToNotes}
                className="px-3.5 py-2 rounded ctgm-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" /> Save to My Notes
              </button>
            </div>
          </div>
        ) : (
          <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
            No scriptures match your filter yet. Administrators can add and schedule daily scriptures in the Leadership Studio.
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
