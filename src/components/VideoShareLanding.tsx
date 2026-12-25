'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  ExternalLink,
  Film,
  Lock,
  LogIn,
  Share2,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { Breadcrumbs } from './Breadcrumbs';
import { ShareSheet } from './ShareSheet';
import { SmartAppBanner } from './SmartAppBanner';
import { ProtectedDownloadLink } from './ProtectedDownloadLink';
import { AuthDialog } from './AuthDialog';
import { usePortal } from './PortalContext';
import {
  buildVideoVariantsForMetadata,
  getCloudinaryVideoThumbnailUrl,
  optimizeCloudinaryUrl,
} from '@/lib/cloudinary-url';
import { buildMediaShareUrl } from '@/lib/site-config';
import type { MediaGalleryItem, MediaVisibilityStatus } from '@/lib/types';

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

export function VideoShareLanding({
  videoId,
  initialStatus,
  visibility,
  canView,
  canShare,
  canDownload,
  item,
}: {
  videoId: string;
  initialStatus: 'ok' | 'auth_required' | 'forbidden' | 'not_found';
  visibility: MediaVisibilityStatus;
  canView: boolean;
  canShare: boolean;
  canDownload: boolean;
  item: MediaGalleryItem | null;
}) {
  const router = useRouter();
  const { user } = usePortal();
  const [authMode, setAuthMode] = useState<'signin' | 'register' | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [quality, setQuality] = useState<'360p' | '480p' | '720p' | '1080p'>('720p');
  const [isStandaloneApp, setIsStandaloneApp] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const standalone =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsStandaloneApp(standalone);
    }
  }, []);

  // Re-validate server state automatically once user signs in or registers
  useEffect(() => {
    if (user && initialStatus === 'auth_required') {
      router.refresh();
    }
  }, [user, initialStatus, router]);

  const canonicalUrl = buildMediaShareUrl(
    'video',
    videoId,
    typeof window !== 'undefined' ? window.location.origin : undefined
  );

  const isDirectVideo =
    Boolean(item?.media_url) &&
    (item!.media_url.includes('res.cloudinary.com') ||
      /\.(mp4|mov|webm|m4v|3gp)(\?|$)/i.test(item!.media_url));
  const ytEmbed = item?.media_url && !isDirectVideo ? getYouTubeEmbedUrl(item.media_url) : null;

  const variants = item?.media_url
    ? item.video_variants && Object.keys(item.video_variants).length > 0
      ? item.video_variants
      : buildVideoVariantsForMetadata(item.media_url, item.height)
    : {};
  const availableQualities = (['1080p', '720p', '480p', '360p'] as const).filter((q) =>
    Boolean(variants[q])
  );
  const selectedQuality = availableQualities.includes(quality)
    ? quality
    : availableQualities[0] || '480p';
  const playbackUrl = variants[selectedQuality] || variants.compressed || item?.media_url || '';
  const posterUrl = item?.media_url
    ? optimizeCloudinaryUrl(item.thumbnail_url, { width: 1200 }) ||
      getCloudinaryVideoThumbnailUrl(item.media_url, 1200)
    : '';

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Media', href: '/media' },
            { label: 'Video Library', href: '/media?tab=videos' },
            { label: item?.title || 'Shared Video' },
          ]}
          backHref="/media?tab=videos"
          backLabel="Media Library"
        />

        {item && (
          <SmartAppBanner
            contentPath={`/media/video/${encodeURIComponent(item.custom_slug || item.id)}`}
            contentTitle={item.title}
          />
        )}

        {initialStatus === 'not_found' || !item ? (
          <div className="ctgm-surface border rounded-lg p-8 text-center space-y-4">
            <Film className="w-10 h-10 mx-auto ctgm-muted" />
            <h1 className="font-serif-editorial text-3xl font-semibold">Video Not Found</h1>
            <p className="text-sm ctgm-muted">
              This shared video may have been removed or the link is incorrect.
            </p>
            <Link href="/media?tab=videos" className="inline-block px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold">
              Browse CTGM Video Library
            </Link>
          </div>
        ) : initialStatus === 'auth_required' || !canView ? (
          <div className="ctgm-surface border rounded-lg p-8 max-w-2xl mx-auto text-center space-y-4">
            <Lock className="w-10 h-10 mx-auto text-[#8B6F3E]" />
            <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              {visibility === 'members_only' ? 'Members-Only Ministry Video' : 'Restricted Video'}
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold">{item.title}</h1>
            <p className="text-sm ctgm-muted leading-relaxed">
              {initialStatus === 'auth_required'
                ? 'Please sign in or register your free CTGM member account to unlock and watch this video. You will return directly to this video right after signing in.'
                : 'You do not currently have access permission to view this video.'}
            </p>
            {initialStatus === 'auth_required' && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" /> Sign In to Watch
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
            <article className="ctgm-surface border rounded-lg overflow-hidden shadow-xs">
              {isDirectVideo ? (
                <div className="aspect-video bg-black">
                  <video
                    key={playbackUrl}
                    src={playbackUrl}
                    poster={posterUrl || undefined}
                    controls
                    playsInline
                    preload="metadata"
                    controlsList={!canDownload ? 'nodownload' : undefined}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : ytEmbed ? (
                <div className="aspect-video bg-black">
                  <iframe
                    src={ytEmbed}
                    title={item.title}
                    className="w-full h-full"
                    allowFullScreen
                  />
                </div>
              ) : null}

              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-data ctgm-muted">
                  <span>
                    {item.category} · {item.media_date}
                    {item.platform ? ` · ${item.platform}` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded border ctgm-surface-alt font-sans font-semibold uppercase text-[10px]">
                    {visibility === 'members_only' ? 'Members Only' : 'Published'}
                  </span>
                </div>

                <h1 className="font-serif-editorial text-2xl sm:text-4xl font-semibold">{item.title}</h1>
                {item.caption && <p className="text-sm ctgm-muted leading-relaxed">{item.caption}</p>}

                <div
                  className="pt-4 border-t flex flex-wrap items-center justify-between gap-3 text-xs"
                  style={{ borderColor: 'var(--ctgm-border)' }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {isDirectVideo && availableQualities.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="ctgm-muted font-medium">Quality:</span>
                        <select
                          value={selectedQuality}
                          onChange={(e) =>
                            setQuality(e.target.value as '360p' | '480p' | '720p' | '1080p')
                          }
                          className="px-2.5 py-1.5 rounded border ctgm-surface font-mono-data"
                        >
                          {availableQualities.map((q) => (
                            <option key={q} value={q}>
                              {q} MP4
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canShare ? (
                      <button
                        type="button"
                        onClick={() => setShareOpen(true)}
                        className="px-4 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" /> Share Video
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] ctgm-muted">
                        <Lock className="w-3 h-3" /> Sharing Disabled
                      </span>
                    )}

                    {isDirectVideo ? (
                      canDownload ? (
                        <ProtectedDownloadLink
                          href={`/api/media/download?id=${encodeURIComponent(item.id)}&quality=${selectedQuality}`}
                          className="px-4 py-2 rounded ctgm-btn-accent font-semibold inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" /> Download Video ({selectedQuality})
                        </ProtectedDownloadLink>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] ctgm-muted">
                          <Lock className="w-3 h-3" /> Viewing Only (Download Disabled)
                        </span>
                      )
                    ) : (
                      <a
                        href={item.media_url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5"
                      >
                        Watch on {item.platform || 'External Platform'} <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </article>

            {/* Smart CTGM App Launch / Install Banner for Web Visitors */}
            {!isStandaloneApp && (
              <div className="ctgm-surface-alt border rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                <div className="flex items-start gap-3">
                  <Smartphone className="w-6 h-6 shrink-0 text-[#8B6F3E] mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold text-sm">Watch in the Official CTGM App</div>
                    <p className="ctgm-muted leading-relaxed">
                      Install the CTGM App on your Android, iPhone, or desktop to open shared CTGM video links directly in the app.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event('ctgm:open-install'))}
                  className="px-4 py-2.5 rounded ctgm-btn-accent font-semibold uppercase tracking-wider shrink-0 cursor-pointer"
                >
                  Download CTGM App
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <AuthDialog
        open={authMode !== null}
        onClose={() => setAuthMode(null)}
        defaultMode={authMode || 'signin'}
        redirectTo={`/media/video/${videoId}`}
        lockToMemberPortal
      />
      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={item?.title || 'CTGM Video'}
        description={item?.caption}
        shareUrl={canonicalUrl}
        kindLabel="Video"
      />
      <SiteFooter />
    </div>
  );
}
