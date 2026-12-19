'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Images,
  Lock,
  Share2,
  X,
} from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { ShareSheet } from '@/components/ShareSheet';
import { ProtectedDownloadLink } from '@/components/ProtectedDownloadLink';
import { usePortal } from '@/components/PortalContext';
import {
  buildVideoVariantsForMetadata,
  getCloudinaryVideoThumbnailUrl,
  optimizeCloudinaryUrl,
} from '@/lib/cloudinary-url';
import { buildMediaShareUrl } from '@/lib/site-config';
import type { MediaGalleryItem } from '@/lib/types';

const MEDIA_CATEGORIES = [
  'All',
  'Conferences',
  'Evangelism',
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

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default function MediaPage() {
  const { mediaAlbums, media, organization } = usePortal();
  const [tab, setTab] = useState<'albums' | 'photos' | 'videos'>('photos');
  const [photoCat, setPhotoCat] = useState('All');
  const [videoCat, setVideoCat] = useState('All');
  const [openAlbumId, setOpenAlbumId] = useState<string | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [videoQualities, setVideoQualities] = useState<Record<string, '360p' | '480p' | '720p' | '1080p'>>({});
  const [shareTarget, setShareTarget] = useState<{
    title: string;
    description?: string | null;
    url: string;
    kindLabel: string;
  } | null>(null);

  useEffect(() => {
    const syncTab = () => {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t === 'albums' || t === 'photos' || t === 'videos') {
        setTab(t);
      }
    };
    syncTab();
    window.addEventListener('popstate', syncTab);
    return () => window.removeEventListener('popstate', syncTab);
  }, []);

  const publishedAlbums = mediaAlbums.filter(
    (a) => a.is_published && (photoCat === 'All' || a.category === photoCat)
  );
  const publishedAlbumIds = new Set(publishedAlbums.map((a) => a.id));

  const publishedPhotos = media.filter(
    (m) =>
      m.media_type === 'image' &&
      m.is_published === true &&
      (!m.album_id || publishedAlbumIds.has(m.album_id))
  );

  const activeAlbum = publishedAlbums.find((a) => a.id === openAlbumId) || null;
  const photos = activeAlbum
    ? publishedPhotos.filter((p) => p.album_id === activeAlbum.id)
    : publishedPhotos.filter((p) => photoCat === 'All' || p.category === photoCat);

  const videos = media.filter(
    (m) =>
      m.media_type === 'video' &&
      m.is_published === true &&
      (videoCat === 'All' || m.category === videoCat)
  );

  const origin = typeof window !== 'undefined' ? window.location.origin : undefined;

  const renderPhotoDownloadButton = (item: MediaGalleryItem, compact = false) => {
    if (item.allow_download === false) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] ctgm-muted">
          <Lock className="w-3 h-3" /> Viewing Only
        </span>
      );
    }
    return (
      <ProtectedDownloadLink
        href={`/api/media/download?id=${encodeURIComponent(item.id)}`}
        kind="photo"
        stopPropagation
        className={`inline-flex items-center gap-1.5 rounded font-semibold transition cursor-pointer ${
          compact ? 'px-2.5 py-1 text-[11px] ctgm-btn-primary' : 'px-3.5 py-2 text-xs ctgm-btn-accent'
        }`}
      >
        <Download className="w-3.5 h-3.5" /> Download Photo
      </ProtectedDownloadLink>
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/' },
            { label: 'Media' },
          ]}
          backHref="/"
          backLabel="Home"
        />

        <div
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-6"
          style={{ borderColor: 'var(--ctgm-border)' }}
        >
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              Group Photos, Photographs &amp; Compressed Video Library
            </div>
            <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold mt-1">
              CTGM Media Gallery
            </h1>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <Link href="/sermons" className="px-3 py-1.5 rounded border ctgm-surface font-semibold hover:underline">
              Open Sermons &amp; Teachings
            </Link>
            {organization.social_links.youtube && (
              <a
                href={organization.social_links.youtube}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded border ctgm-surface font-semibold hover:underline"
              >
                YouTube Channel
              </a>
            )}
            {organization.social_links.whatsapp_channel && (
              <a
                href={organization.social_links.whatsapp_channel}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded ctgm-btn-accent font-semibold"
              >
                Join WhatsApp Channel
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('photos');
              setOpenAlbumId(null);
            }}
            className={`px-4 py-2 rounded border inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'photos' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" /> Photo Gallery ({publishedPhotos.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('albums');
              setOpenAlbumId(null);
            }}
            className={`px-4 py-2 rounded border inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'albums' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
            }`}
          >
            <Images className="w-3.5 h-3.5" /> Group Photos ({publishedAlbums.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('videos')}
            className={`px-4 py-2 rounded border inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'videos' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
            }`}
          >
            <Film className="w-3.5 h-3.5" /> Video Library ({videos.length})
          </button>
        </div>

        {/* GROUP PHOTOS & PHOTO GALLERY */}
        {(tab === 'photos' || tab === 'albums') && (
          <section className="space-y-6">
            {!activeAlbum ? (
              <>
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

                {publishedAlbums.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-serif-editorial text-2xl font-semibold">Group Photo Albums &amp; Collections</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {publishedAlbums.map((alb) => {
                        const albPhotos = publishedPhotos.filter((p) => p.album_id === alb.id);
                        const cover = alb.cover_url || albPhotos[0]?.media_url;
                        const canShareAlb = alb.allow_share !== false;
                        return (
                          <div
                            key={alb.id}
                            className="ctgm-surface border rounded overflow-hidden flex flex-col justify-between hover:shadow-md transition"
                          >
                            <button
                              type="button"
                              onClick={() => setOpenAlbumId(alb.id)}
                              className="text-left cursor-pointer"
                            >
                              {cover ? (
                                <img
                                  src={optimizeCloudinaryUrl(cover, { width: 800 })}
                                  alt={alb.title}
                                  className="w-full h-52 object-cover"
                                />
                              ) : (
                                <div className="w-full h-52 ctgm-surface-alt flex items-center justify-center ctgm-muted text-xs">
                                  <FolderOpen className="w-6 h-6 mr-2" /> Group Photo Album
                                </div>
                              )}
                              <div className="p-4 space-y-1">
                                <div
                                  className="flex justify-between items-center text-[11px] font-semibold uppercase tracking-wider"
                                  style={{ color: 'var(--ctgm-secondary)' }}
                                >
                                  <span>
                                    {alb.category} · {alb.album_date}
                                  </span>
                                  <span className="font-mono-data">{albPhotos.length} photos</span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-serif-editorial text-xl font-semibold">{alb.title}</span>
                                  {alb.visibility === 'members_only' && (
                                    <span className="px-1.5 py-0.5 rounded ctgm-surface-alt text-[10px] font-semibold">
                                      Members
                                    </span>
                                  )}
                                </div>
                                {alb.description && <p className="text-xs ctgm-muted line-clamp-2">{alb.description}</p>}
                              </div>
                            </button>

                            <div
                              className="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                              style={{ borderColor: 'var(--ctgm-border)' }}
                            >
                              <Link href={`/media/album/${alb.id}`} className="underline font-semibold">
                                Open Album Page
                              </Link>
                              <div className="flex items-center gap-2">
                                {canShareAlb && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShareTarget({
                                        title: alb.title,
                                        description: alb.description,
                                        url: buildMediaShareUrl('album', alb.id, origin),
                                        kindLabel: 'Group Album',
                                      })
                                    }
                                    className="px-2.5 py-1 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Share2 className="w-3 h-3" /> Share
                                  </button>
                                )}
                                {alb.allow_download !== false && albPhotos.length > 0 && (
                                  <ProtectedDownloadLink
                                    href={`/api/media/download?albumId=${encodeURIComponent(alb.id)}`}
                                    kind="album"
                                    className="px-2.5 py-1 rounded ctgm-btn-accent font-semibold inline-flex items-center gap-1"
                                  >
                                    <Download className="w-3 h-3" /> ZIP
                                  </ProtectedDownloadLink>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tab === 'albums' && publishedAlbums.length === 0 && (
                  <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                    No public or accessible group photo albums available yet.
                  </div>
                )}

                {tab === 'photos' && (photos.filter((p) => !p.album_id).length > 0 || publishedAlbums.length === 0) ? (
                  <div className="space-y-3">
                    {publishedAlbums.length > 0 && (
                      <h2 className="font-serif-editorial text-xl font-semibold">Additional Gallery Photos</h2>
                    )}
                    {(publishedAlbums.length > 0 ? photos.filter((p) => !p.album_id) : photos).length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {(publishedAlbums.length > 0 ? photos.filter((p) => !p.album_id) : photos).map((p, idx) => (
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
                                <div
                                  className="flex justify-between items-center text-[11px] font-semibold uppercase tracking-wider"
                                  style={{ color: 'var(--ctgm-secondary)' }}
                                >
                                  <span>
                                    {p.category} · {p.media_date}
                                  </span>
                                  {p.visibility === 'members_only' && (
                                    <span className="px-1.5 py-0.5 rounded ctgm-surface-alt text-[10px]">Members</span>
                                  )}
                                </div>
                                <div className="font-semibold text-sm">{p.title}</div>
                                {p.caption && <p className="text-xs ctgm-muted">{p.caption}</p>}
                              </div>
                            </div>
                            <div
                              className="px-4 py-3 border-t flex items-center justify-between gap-2"
                              style={{ borderColor: 'var(--ctgm-border)' }}
                            >
                              <span className="text-[11px] ctgm-muted">Click photo to zoom</span>
                              {renderPhotoDownloadButton(p, true)}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                        No published photographs in this category yet.
                      </div>
                    )}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="space-y-5">
                <div
                  className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"
                  style={{ borderColor: 'var(--ctgm-border)' }}
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => setOpenAlbumId(null)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer mb-2"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to All Albums
                    </button>
                    <h2 className="font-serif-editorial text-2xl sm:text-3xl font-semibold">{activeAlbum.title}</h2>
                    <p className="text-xs ctgm-muted mt-0.5">
                      {activeAlbum.category} · {activeAlbum.album_date} · {photos.length} photos
                      {activeAlbum.description ? ` — ${activeAlbum.description}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {activeAlbum.allow_share !== false && (
                      <button
                        type="button"
                        onClick={() =>
                          setShareTarget({
                            title: activeAlbum.title,
                            description: activeAlbum.description,
                            url: buildMediaShareUrl('album', activeAlbum.id, origin),
                            kindLabel: 'Group Album',
                          })
                        }
                        className="px-3.5 py-2 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" /> Share Album
                      </button>
                    )}
                    {activeAlbum.allow_download !== false && photos.length > 0 && (
                      <ProtectedDownloadLink
                        href={`/api/media/download?albumId=${encodeURIComponent(activeAlbum.id)}`}
                        kind="album"
                        className="px-3.5 py-2 rounded ctgm-btn-accent font-semibold inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Album (.zip)
                      </ProtectedDownloadLink>
                    )}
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
                          className="px-4 py-3 border-t flex items-center justify-between gap-2"
                          style={{ borderColor: 'var(--ctgm-border)' }}
                        >
                          <span className="text-[11px] ctgm-muted">Click to view full size</span>
                          {renderPhotoDownloadButton(p, true)}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                    No published photos inside this album yet.
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* VIDEOS */}
        {tab === 'videos' && (
          <section className="space-y-6">
            <div className="flex flex-wrap gap-1.5">
              {MEDIA_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setVideoCat(c)}
                  className={`px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer ${
                    videoCat === c ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {videos.length > 0 ? (
                videos.map((v) => {
                  const isCloudinaryOrDirectVideo =
                    v.media_url.includes('res.cloudinary.com') ||
                    /\.(mp4|mov|webm|m4v|3gp)(\?|$)/i.test(v.media_url);
                  const ytEmbed = !isCloudinaryOrDirectVideo ? getYouTubeEmbedUrl(v.media_url) : null;

                  const variants =
                    v.video_variants && Object.keys(v.video_variants).length > 0
                      ? v.video_variants
                      : buildVideoVariantsForMetadata(v.media_url, v.height);

                  const availableQualities = (['1080p', '720p', '480p', '360p'] as const).filter((q) =>
                    Boolean(variants[q])
                  );
                  const defaultQ = availableQualities.includes('720p')
                    ? '720p'
                    : availableQualities[0] || '480p';
                  const activeQuality = videoQualities[v.id] || defaultQ;
                  const playbackUrl = variants[activeQuality] || variants.compressed || v.media_url;
                  const posterUrl =
                    optimizeCloudinaryUrl(v.thumbnail_url, { width: 960 }) ||
                    getCloudinaryVideoThumbnailUrl(v.media_url, 960);

                  return (
                    <div
                      key={v.id}
                      className="ctgm-surface border rounded overflow-hidden p-5 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        {isCloudinaryOrDirectVideo ? (
                          <div className="aspect-video rounded overflow-hidden bg-black">
                            <video
                              key={playbackUrl}
                              src={playbackUrl}
                              poster={posterUrl || undefined}
                              controls
                              playsInline
                              preload="metadata"
                              controlsList={v.allow_download === false ? 'nodownload' : undefined}
                              className="w-full h-full object-contain"
                            />
                          </div>
                        ) : ytEmbed ? (
                          <div className="aspect-video rounded overflow-hidden bg-black">
                            <iframe src={ytEmbed} title={v.title} className="w-full h-full" allowFullScreen />
                          </div>
                        ) : null}

                        <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-mono-data ctgm-muted">
                          <span>
                            {v.platform || 'CTGM Video'} · {v.category} · {v.media_date}
                            {v.file_bytes ? ` · ${formatFileSize(v.file_bytes)}` : ''}
                          </span>
                          {v.visibility === 'members_only' && (
                            <span className="px-2 py-0.5 rounded ctgm-surface-alt font-sans font-semibold text-[10px] uppercase">
                              Members Only
                            </span>
                          )}
                        </div>
                        <Link href={`/media/video/${v.id}`} className="block font-serif-editorial text-xl font-semibold hover:underline">
                          {v.title}
                        </Link>
                        {v.caption && <p className="text-xs ctgm-muted">{v.caption}</p>}
                      </div>

                      <div
                        className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                        style={{ borderColor: 'var(--ctgm-border)' }}
                      >
                        {isCloudinaryOrDirectVideo && availableQualities.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <span className="ctgm-muted">Quality:</span>
                            <select
                              value={activeQuality}
                              onChange={(e) =>
                                setVideoQualities((prev) => ({
                                  ...prev,
                                  [v.id]: e.target.value as '360p' | '480p' | '720p' | '1080p',
                                }))
                              }
                              className="px-2 py-1 rounded border ctgm-surface font-mono-data"
                            >
                              {availableQualities.map((q) => (
                                <option key={q} value={q}>
                                  {q} MP4
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                          {v.allow_share !== false && (
                            <button
                              type="button"
                              onClick={() =>
                                setShareTarget({
                                  title: v.title,
                                  description: v.caption,
                                  url: buildMediaShareUrl('video', v.id, origin),
                                  kindLabel: 'Video',
                                })
                              }
                              className="px-3 py-1.5 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" /> Share
                            </button>
                          )}

                          {isCloudinaryOrDirectVideo ? (
                            v.allow_download === false ? (
                              <span className="inline-flex items-center gap-1 text-[11px] ctgm-muted">
                                <Lock className="w-3.5 h-3.5" /> Viewing Only
                              </span>
                            ) : (
                              <ProtectedDownloadLink
                                href={`/api/media/download?id=${encodeURIComponent(v.id)}&quality=${activeQuality}`}
                                className="px-3.5 py-1.5 rounded ctgm-btn-accent font-semibold inline-flex items-center gap-1.5"
                              >
                                <Download className="w-3.5 h-3.5" /> Download ({activeQuality})
                              </ProtectedDownloadLink>
                            )
                          ) : (
                            <a
                              href={v.media_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 font-semibold underline"
                            >
                              Open on {v.platform || 'Platform'} <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="md:col-span-2 ctgm-surface border rounded p-8 text-center text-sm ctgm-muted">
                  No published videos yet. Authorized media leaders can upload compressed videos in Leadership Studio.
                </div>
              )}
            </div>
          </section>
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
            <div>{renderPhotoDownloadButton(photos[lightboxIdx])}</div>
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

      <ShareSheet
        open={shareTarget !== null}
        onClose={() => setShareTarget(null)}
        title={shareTarget?.title || ''}
        description={shareTarget?.description}
        shareUrl={shareTarget?.url || ''}
        kindLabel={shareTarget?.kindLabel || 'Media'}
      />
      <SiteFooter />
    </div>
  );
}
