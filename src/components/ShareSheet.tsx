'use client';

import React, { useState } from 'react';
import { Check, Copy, Mail, MessageSquare, Share2, X } from 'lucide-react';

export function ShareSheet({
  open,
  onClose,
  title,
  description,
  shareUrl,
  kindLabel = 'Video',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string | null;
  shareUrl: string;
  kindLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const summaryText = `${title}${description ? ` — ${description.slice(0, 110)}` : ''} | Christ Testament Global Mission`;
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(`${summaryText}\n${shareUrl}`);

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title,
          text: summaryText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or browser blocked
      }
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
      onClick={onClose}
    >
      <div
        className="ctgm-surface border rounded-t-2xl sm:rounded-xl w-full max-w-md shadow-2xl overflow-hidden safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-4 text-white flex items-center justify-between"
          style={{ backgroundColor: 'var(--ctgm-nav)' }}
        >
          <div>
            <div className="text-[10px] uppercase tracking-widest text-[#C6A464] font-semibold">
              Share {kindLabel} · Christ Testament Global Mission
            </div>
            <h3 className="font-serif-editorial text-xl font-semibold line-clamp-1">{title}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close share sheet" className="p-1.5 rounded hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="ctgm-surface-alt border rounded p-2.5 flex items-center justify-between gap-2">
            <code className="font-mono-data truncate flex-1">{shareUrl}</code>
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-semibold">
            <a
              href={`https://wa.me/?text=${encodedText}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2.5 rounded border ctgm-surface hover:opacity-85 flex items-center justify-center gap-1.5 bg-emerald-50 text-emerald-900 border-emerald-200"
            >
              WhatsApp
            </a>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2.5 rounded border ctgm-surface hover:opacity-85 flex items-center justify-center gap-1.5 bg-blue-50 text-blue-900 border-blue-200"
            >
              Facebook
            </a>
            <a
              href={`https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(summaryText)}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2.5 rounded border ctgm-surface hover:opacity-85 flex items-center justify-center gap-1.5 bg-sky-50 text-sky-900 border-sky-200"
            >
              Telegram
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent(`${title} — CTGM`)}&body=${encodedText}`}
              className="px-3 py-2.5 rounded border ctgm-surface-alt hover:opacity-85 flex items-center justify-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" /> Email
            </a>
            <a
              href={`sms:?body=${encodedText}`}
              className="px-3 py-2.5 rounded border ctgm-surface-alt hover:opacity-85 flex items-center justify-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" /> SMS
            </a>
            {hasNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="px-3 py-2.5 rounded ctgm-btn-accent flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" /> Other Apps
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
