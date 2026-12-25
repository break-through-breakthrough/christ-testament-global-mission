'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FolderOpen,
  Lock,
  LogIn,
  Share2,
  UserPlus,
  X,
} from 'lucide-react';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { Breadcrumbs } from './Breadcrumbs';
import { ShareSheet } from './ShareSheet';
import { SmartAppBanner } from './SmartAppBanner';
import { ProtectedDownloadLink } from './ProtectedDownloadLink';
import { AuthDialog } from './AuthDialog';
import { usePortal } from './PortalContext';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { buildMediaShareUrl } from '@/lib/site-config';
import type { MediaAlbumItem, MediaGalleryItem, MediaVisibilityStatus } from '@/lib/types';

export function AlbumShareView({
  albumId,
  initialStatus,
  visibility,
  canView,
  canShare,
  canDownload,
  album,
  photos,
}: {
  albumId: string;
  initialStatus: 'ok' | 'auth_required' | 'forbidden' | 'not_found';
  visibility: MediaVisibilityStatus;
  canView: boolean;
  canShare: boolean;
  canDownload: boolean;
  album: MediaAlbumItem | null;
  photos: MediaGalleryItem[];
}) {
  const router = useRouter();
  const { user } = usePortal();
  const [authMode, setAuthMode] = useState<'signin' | 'register' | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    if (user && initialStatus === 'auth_required') {
      router.refresh();
    }
  }, [user, initialStatus, router]);

  const canonicalUrl = buildMediaShareUrl(
    'album',
    albumId,
    typeof window !== 'undefined' ? window.location.origin : undefined
  );

  const canDownloadPhoto = (p: MediaGalleryItem) => canDownload && p.allow_download !== false;

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Media', href: '/media' },
            { label: 'Group Photos', href: '/media?tab=albums' },
            { label: album?.title || 'Album' },
          ]}
          backHref="/media?tab=albums"
          backLabel="All Albums"
        />

        {album && (
          <SmartAppBanner
            contentPath={`/media/album/${encodeURIComponent(album.custom_slug || album.id)}`}
            contentTitle={album.title}
          />
        )}

        {initialStatus === 'not_found' || !album ? (
          <div className="ctgm-surface border rounded-lg p-8 text-center space-y-4">
            <FolderOpen className="w-10 h-10 mx-auto ctgm-muted" />
            <h1 className="font-serif-editorial text-3xl font-semibold">Group Album Not Found</h1>
            <p className="text-sm ctgm-muted">This photo album could not be found or was removed.</p>
            <Link href="/media?tab=albums" className="inline-block px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold">
              Back to Group Photos
            </Link>
          </div>
        ) : initialStatus === 'auth_required' || !canView ? (
          <div className="ctgm-surface border rounded-lg p-8 max-w-2xl mx-auto text-center space-y-4">
            <Lock className="w-10 h-10 mx-auto text-[#8B6F3E]" />
            <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              {visibility === 'members_only' ? 'Members-Only Group Photos Album' : 'Restricted Group Photos'}
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold">{album.title}</h1>
            <p className="text-sm ctgm-muted leading-relaxed">
              {initialStatus === 'auth_required'
                ? 'This group photo album is shared exclusively with registered CTGM members. Sign in or register for free to view this album right away.'
                : 'You do not have permission to view this private album.'}
            </p>
            {initialStatus === 'auth_required' && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" /> Sign In to View Album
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
          <>
            <div className="ctgm-surface border rounded-lg p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-data ctgm-muted">
                    <span>
                      {album.category} · {album.album_date}
                    </span>
                    {album.event_name && <span>· {album.event_name}</span>}
                    <span className="px-2 py-0.5 rounded border ctgm-surface-alt font-sans font-semibold uppercase text-[10px]">
                      {visibility === 'members_only' ? 'Members Only' : 'Public Album'}
                    </span>
                  </div>
                  <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold">{album.title}</h1>
                  {album.description && <p className="text-sm ctgm-muted max-w-2xl">{album.description}</p>}
                  <div className="text-xs font-mono-data ctgm-muted">{photos.length} photograph(s)</div>
                </div>

                <div className="flex flex-wrap gap-2 text-xs shrink-0">
                  {canShare && (
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="px-4 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Share Album
                    </button>
                  )}
                  {canDownload && photos.length > 0 ? (
                    <ProtectedDownloadLink
                      href={`/api/media/download?albumId=${encodeURIComponent(album.id)}`}
                      kind="album"
                      className="px-4 py-2 rounded ctgm-btn-accent font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Album (.zip)
                    </ProtectedDownloadLink>
                  ) : (
                    <span className="px-3 py-2 rounded border ctgm-surface-alt text-[11px] ctgm-muted inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Viewing Only
                    </span>
                  )}
                </div>
              </div>
            </div>

            {photos.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {photos.map((p, idx) => (
                  <div
                    key={p.id}
                    onClick={() => setLightboxIdx(idx)}
                    className="ctgm-surface border rounded overflow-hidden cursor-pointer hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <img
                        src={optimizeCloudinaryUrl(p.media_url, { width: 800 })}
                        alt={p.title}
                        className="w-full h-56 object-cover"
                      />
                      <div className="p-4 space-y-1">
                        <div className="font-semibold text-sm">{p.title}</div>
                        {p.caption && <p className="text-xs ctgm-muted">{p.caption}</p>}
                      </div>
                    </div>
                    <div
                      className="px-4 py-3 border-t flex items-center justify-between gap-2 text-xs"
                      style={{ borderColor: 'var(--ctgm-border)' }}
                    >
                      <span className="text-[11px] ctgm-muted">Tap to enlarge</span>
                      {canDownloadPhoto(p) ? (
                        <ProtectedDownloadLink
                          href={`/api/media/download?id=${encodeURIComponent(p.id)}`}
                          kind="photo"
                          stopPropagation
                          className="px-2.5 py-1 rounded ctgm-btn-primary text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" /> Download
                        </ProtectedDownloadLink>
                      ) : (
                        <span className="text-[11px] ctgm-muted inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Viewing Only
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                No photographs published in this album yet.
              </div>
            )}
          </>
        )}
      </main>

      {lightboxIdx !== null && photos[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          {photos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIdx((lightboxIdx - 1 + photos.length) % photos.length);
              }}
              className="absolute left-3 p-2 rounded-full bg-black/60 text-white cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}
          <div
            className="max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={optimizeCloudinaryUrl(photos[lightboxIdx].media_url, { width: 1600 })}
              alt={photos[lightboxIdx].title}
              className="max-h-[76vh] max-w-full rounded"
            />
            <div className="text-white text-xs text-center">
              <strong>{photos[lightboxIdx].title}</strong>
              {photos[lightboxIdx].caption ? ` — ${photos[lightboxIdx].caption}` : ''}
            </div>
            {canDownloadPhoto(photos[lightboxIdx]) && (
              <ProtectedDownloadLink
                href={`/api/media/download?id=${encodeURIComponent(photos[lightboxIdx].id)}`}
                kind="photo"
                className="px-4 py-2 rounded ctgm-btn-accent text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download High-Quality Photo
              </ProtectedDownloadLink>
            )}
          </div>
          {photos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIdx((lightboxIdx + 1) % photos.length);
              }}
              className="absolute right-3 p-2 rounded-full bg-black/60 text-white cursor-pointer"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          )}
        </div>
      )}

      <AuthDialog
        open={authMode !== null}
        onClose={() => setAuthMode(null)}
        defaultMode={authMode || 'signin'}
        redirectTo={`/media/album/${albumId}`}
        lockToMemberPortal
      />
      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={album?.title || 'CTGM Group Photos'}
        description={album?.description}
        shareUrl={canonicalUrl}
        kindLabel="Group Album"
      />
      <SiteFooter />
    </div>
  );
}
