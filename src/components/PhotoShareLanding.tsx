'use client';

import React, { useState } from 'react';
import { Download, Lock, LogIn, Share2, UserPlus } from 'lucide-react';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { Breadcrumbs } from './Breadcrumbs';
import { AuthDialog } from './AuthDialog';
import { ShareSheet } from './ShareSheet';
import { SmartAppBanner } from './SmartAppBanner';
import { ProtectedDownloadLink } from './ProtectedDownloadLink';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { buildMediaShareUrl } from '@/lib/site-config';
import type { MediaGalleryItem, MediaVisibilityStatus } from '@/lib/types';

export function PhotoShareLanding({
  photoId,
  initialStatus,
  visibility,
  canView,
  canShare,
  canDownload,
  item,
}: {
  photoId: string;
  initialStatus: 'ok' | 'auth_required' | 'forbidden' | 'not_found';
  visibility: MediaVisibilityStatus;
  canView: boolean;
  canShare: boolean;
  canDownload: boolean;
  item: MediaGalleryItem | null;
}) {
  const [authMode, setAuthMode] = useState<'signin' | 'register' | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const slugOrId = item?.custom_slug || item?.id || photoId;
  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
  const shareUrl = buildMediaShareUrl('photo', slugOrId, origin);
  const sharePath = `/media/photo/${encodeURIComponent(slugOrId)}`;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Breadcrumbs
          items={[{ label: 'Media', href: '/media' }, { label: item?.title || 'Photograph' }]}
          backHref="/media"
          backLabel="Back to Media"
        />

        {item && (
          <SmartAppBanner
            contentPath={`/media/photo/${encodeURIComponent(item.custom_slug || item.id)}`}
            contentTitle={item.title}
          />
        )}

        {initialStatus === 'not_found' || !item ? (
          <div className="ctgm-surface border rounded-lg p-10 text-center space-y-2">
            <h1 className="font-serif-editorial text-2xl font-semibold">Photograph Not Found</h1>
            <p className="text-sm ctgm-muted">This photo link may have been removed or unpublished.</p>
          </div>
        ) : !canView ? (
          <div className="ctgm-surface border rounded-lg p-10 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full ctgm-surface-alt border flex items-center justify-center">
              <Lock className="w-6 h-6 text-[#8B6F3E]" />
            </div>
            <h1 className="font-serif-editorial text-2xl font-semibold">
              {visibility === 'members_only' ? 'Members-Only Photograph' : 'Restricted Photograph'}
            </h1>
            <p className="text-sm ctgm-muted max-w-md mx-auto">
              {initialStatus === 'auth_required'
                ? 'Sign in or register for free to view this CTGM photograph.'
                : 'You do not have permission to view this private photograph.'}
            </p>
            {initialStatus === 'auth_required' && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" /> Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className="px-5 py-2.5 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" /> Register for Free
                </button>
              </div>
            )}
          </div>
        ) : (
          <article className="ctgm-surface border rounded-lg overflow-hidden">
            <div className="bg-black flex items-center justify-center">
              <img
                src={optimizeCloudinaryUrl(item.media_url, { width: 1600 })}
                alt={item.title}
                className="w-full max-h-[72vh] object-contain"
              />
            </div>
            <div className="p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono-data ctgm-muted">
                    {item.category} · {item.media_date}
                  </div>
                  <h1 className="font-serif-editorial text-3xl font-semibold">{item.title}</h1>
                  {item.caption && <p className="text-sm ctgm-muted">{item.caption}</p>}
                </div>
                <div className="flex flex-wrap gap-2 text-xs shrink-0">
                  {canShare && (
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="px-4 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Share Photo
                    </button>
                  )}
                  {canDownload ? (
                    <ProtectedDownloadLink
                      href={`/api/media/download?id=${encodeURIComponent(item.id)}`}
                      kind="photo"
                      className="px-4 py-2 rounded ctgm-btn-accent font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Photo
                    </ProtectedDownloadLink>
                  ) : (
                    <span className="px-3 py-2 rounded border ctgm-surface-alt ctgm-muted inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Viewing Only
                    </span>
                  )}
                </div>
              </div>
            </div>
          </article>
        )}
      </main>
      <SiteFooter />

      <AuthDialog
        open={authMode !== null}
        onClose={() => setAuthMode(null)}
        defaultMode={authMode || 'signin'}
        redirectTo={sharePath}
        lockToMemberPortal
      />
      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={item?.title || 'CTGM Photograph'}
        description={item?.caption || 'View this photograph on Christ Testament Global Mission.'}
        shareUrl={shareUrl}
        kindLabel="Photograph"
      />
    </div>
  );
}
