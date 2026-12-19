'use client';

import React, { useState } from 'react';
import { Check, Copy, Link2, Sparkles } from 'lucide-react';
import { buildMediaShareUrl, type ShareEntityKind } from '@/lib/site-config';
import { slugifyTitle, validateCustomSlug } from '@/lib/slugs';

export function CustomShareLinkEditor({
  entityType,
  entityId,
  title,
  description,
  thumbnailUrl,
  visibility,
  initialSlug,
  onUpdated,
}: {
  entityType: ShareEntityKind;
  entityId: string;
  title: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  visibility?: string | null;
  initialSlug?: string | null;
  onUpdated: (newSlug: string | null, message: string) => void;
}) {
  const [slugInput, setSlugInput] = useState(initialSlug || '');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');

  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
  const effectiveSlugOrId = slugInput.trim() ? slugifyTitle(slugInput) : entityId;
  const finalUrl = buildMediaShareUrl(entityType, effectiveSlugOrId, origin);
  const isPrivate = visibility === 'members_only' || visibility === 'leaders_only' || visibility === 'unpublished';
  const previewImage = isPrivate ? '/icon-512.png' : thumbnailUrl || '/icon-512.png';
  const previewTitle = isPrivate
    ? `CTGM ${visibility === 'members_only' ? 'Members-Only' : 'Restricted'} ${
        entityType === 'album' ? 'Group Photos' : entityType === 'video' ? 'Video' : entityType === 'photo' ? 'Photograph' : 'Sermon'
      }`
    : title || 'CTGM Ministry Media';
  const previewDesc = isPrivate
    ? 'Sign in to Christ Testament Global Mission to view this protected content.'
    : description || `Open on Christ Testament Global Mission (${entityType}).`;

  const handleSave = async () => {
    setErr('');
    if (slugInput.trim()) {
      const check = validateCustomSlug(slugInput);
      if (!check.ok) {
        setErr(check.error || 'Invalid custom link slug.');
        return;
      }
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/media-slug', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType,
          entityId,
          slug: slugInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(data.error || 'Could not update custom share link.');
        return;
      }
      setSlugInput(data.customSlug || '');
      onUpdated(
        data.customSlug || null,
        data.previousSlugRedirected
          ? 'Custom share link updated! Previous link now redirects automatically.'
          : 'Custom share link saved.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(finalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="ctgm-surface-alt border rounded p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold flex items-center gap-1.5">
          <Link2 className="w-3.5 h-3.5 text-[#8B6F3E]" />
          CUSTOM SHARE LINK
        </div>
        <button
          type="button"
          onClick={() => setSlugInput(slugifyTitle(title))}
          className="inline-flex items-center gap-1 px-2 py-1 rounded border ctgm-surface font-medium cursor-pointer"
        >
          <Sparkles className="w-3 h-3" /> Auto-Generate from Title
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={slugInput}
          onChange={(e) => {
            setErr('');
            setSlugInput(e.target.value);
          }}
          placeholder="e.g. sunday-worship-service"
          className="flex-1 px-3 py-2 rounded border ctgm-surface font-mono-data"
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-3.5 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Link'}
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="px-3.5 py-2 rounded border ctgm-surface font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Link'}
        </button>
      </div>

      <div className="text-[11px] font-mono-data ctgm-muted break-all">
        Final URL: <span className="text-[#161E2E] dark:text-white font-semibold">{finalUrl}</span>
      </div>
      {err && <div className="text-[11px] text-red-700 font-medium">{err}</div>}

      {/* Live Social Media Link Preview Card (WhatsApp / Facebook) */}
      <div className="space-y-1">
        <div className="text-[10px] uppercase tracking-wider font-semibold ctgm-muted">
          Social Media Preview ({isPrivate ? 'Protected Members-Only Card' : 'Public Thumbnail Card'})
        </div>
        <div className="border rounded overflow-hidden ctgm-surface flex flex-col sm:flex-row">
          <img
            src={previewImage}
            alt={previewTitle}
            className="w-full sm:w-28 h-28 sm:h-auto object-cover border-b sm:border-b-0 sm:border-r shrink-0 bg-[#161E2E]"
            style={{ borderColor: 'var(--ctgm-border)' }}
          />
          <div className="p-2.5 space-y-0.5 min-w-0">
            <div className="text-[10px] uppercase tracking-wide font-semibold text-[#8B6F3E]">
              Christ Testament Global Mission
            </div>
            <div className="font-semibold text-xs truncate">{previewTitle}</div>
            <div className="text-[11px] ctgm-muted line-clamp-2">{previewDesc}</div>
            <div className="text-[10px] font-mono-data ctgm-muted truncate">{finalUrl}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
