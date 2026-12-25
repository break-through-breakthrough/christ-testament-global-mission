'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  FolderOpen,
  FolderPlus,
  ImageIcon,
  Lock,
  Pencil,
  Share2,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { CustomShareLinkEditor } from './CustomShareLinkEditor';
import { DocumentAttachmentsPanel } from './DocumentAttachmentsPanel';
import {
  buildVideoVariantsForMetadata,
  getCloudinaryVideoThumbnailUrl,
  optimizeCloudinaryUrl,
} from '@/lib/cloudinary-url';
import { getNairobiToday } from '@/lib/daily-cycle';
import { canRectifyExisting, hasPermission } from '@/lib/permissions';
import {
  uploadFileToMediaStorage,
  uploadMediaDirectToCloudinary,
} from '@/lib/upload-client';
import type {
  MediaAlbumItem,
  MediaGalleryItem,
  MediaVisibilityStatus,
  SermonItem,
} from '@/lib/types';

const ALBUM_PRESETS = [
  'Last Mission',
  "Last Year's Mission",
  'Christmas Mission 2026',
  'Youth Conference',
  'Evangelism Outreach',
];

const MEDIA_CATEGORIES = [
  'Evangelism',
  'Conferences',
  'Baptisms',
  'Prayer meetings',
  'Projects',
  'Church activities',
];

const VISIBILITY_LABELS: Record<MediaVisibilityStatus, string> = {
  published: 'Published (Public)',
  members_only: 'Members Only',
  leaders_only: 'Leaders Only',
  unpublished: 'Unpublished Draft',
};

export function StudioMediaManager({ onSaved }: { onSaved: (msg: string) => void }) {
  const { sermons, mediaAlbums, media, user, refresh } = usePortal();
  const canRectify = canRectifyExisting(user);
  const canManageMedia = hasPermission(user, 'media.manage') || canRectify;
  const uploadFormRef = useRef<HTMLFormElement | null>(null);
  const today = getNairobiToday();

  const [subTab, setSubTab] = useState<'photos' | 'videos' | 'sermons'>('photos');

  // --- SERMONS STATE ---
  const [serForm, setSerForm] = useState({
    title: '',
    preacher: '',
    sermon_date: today,
    bible_reference: '',
    description: '',
    youtube_url: '',
    facebook_url: '',
    audio_url: '',
    sermon_notes: '',
    category: 'General',
  });
  const [editingSermonId, setEditingSermonId] = useState<string | null>(null);

  // --- BULK PHOTO UPLOAD & ALBUM CREATION ---
  const [uploadMode, setUploadMode] = useState<'new' | 'existing'>('new');
  const [selectedTargetAlbumId, setSelectedTargetAlbumId] = useState('');
  const [newAlbumForm, setNewAlbumForm] = useState({
    title: '',
    description: '',
    event_name: '',
    album_date: today,
    category: 'Evangelism',
    visibility: 'unpublished' as MediaVisibilityStatus,
    allow_share: true,
    allow_download: true,
  });
  const [photoUploadVisibility, setPhotoUploadVisibility] = useState<MediaVisibilityStatus>('unpublished');
  const [photoAllowDownload, setPhotoAllowDownload] = useState(true);
  const [photoAllowShare, setPhotoAllowShare] = useState(true);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploadingProgress, setUploadingProgress] = useState('');
  const [photoInlineMsg, setPhotoInlineMsg] = useState('');

  // --- DIRECT VIDEO UPLOAD & COMPRESSION ---
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [videoFormMeta, setVideoFormMeta] = useState({
    title: '',
    category: 'Conferences',
    caption: '',
    media_date: today,
    visibility: 'unpublished' as MediaVisibilityStatus,
    allow_download: true,
    allow_share: true,
    thumbnail_url: '',
  });
  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);
  const [videoUploadStatus, setVideoUploadStatus] = useState('');
  const [videoInlineMsg, setVideoInlineMsg] = useState('');
  const [uploadingCustomThumb, setUploadingCustomThumb] = useState(false);

  // --- EXTERNAL VIDEO LINK FORM ---
  const [videoLinkForm, setVideoLinkForm] = useState({
    title: '',
    category: 'Conferences',
    media_url: '',
    platform: 'YouTube',
    caption: '',
    media_date: today,
  });

  // --- MANAGEMENT / PRIVATE AREA FILTERING & EDITING ---
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'unpublished' | 'published'>('all');
  const [openAlbumId, setOpenAlbumId] = useState<string | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [bulkMoveAlbumId, setBulkMoveAlbumId] = useState('');

  const [editingAlbum, setEditingAlbum] = useState<MediaAlbumItem | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaGalleryItem | null>(null);
  const [replacingMedia, setReplacingMedia] = useState(false);

  const imageItems = useMemo(() => media.filter((m) => m.media_type === 'image'), [media]);
  const videoItems = useMemo(() => media.filter((m) => m.media_type === 'video'), [media]);

  const filteredPhotos = useMemo(() => {
    return imageItems.filter((p) => {
      if (openAlbumId && p.album_id !== openAlbumId) return false;
      if (visibilityFilter === 'unpublished' && p.is_published) return false;
      if (visibilityFilter === 'published' && !p.is_published) return false;
      return true;
    });
  }, [imageItems, openAlbumId, visibilityFilter]);

  const reportError = async (res: Response, fallback: string) => {
    const d = await res.json().catch(() => ({}));
    onSaved(`Error: ${d.error || fallback}`);
  };

  // BULK PHOTO UPLOAD WITH AUTOMATIC COMPRESSION & DOWNLOAD PERMISSION CONTROL
  const handleBulkPhotoUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhotoInlineMsg('');
    if (pendingFiles.length === 0) {
      setPhotoInlineMsg('Error: Please select one or more photos to upload.');
      onSaved('Error: Please select one or more photos to upload.');
      return;
    }
    if (uploadMode === 'new' && !newAlbumForm.title.trim()) {
      setPhotoInlineMsg('Error: Enter an Album / Group Title before uploading.');
      onSaved('Error: Enter an Album / Group Title before uploading.');
      return;
    }
    if (uploadMode === 'existing' && !selectedTargetAlbumId) {
      setPhotoInlineMsg('Error: Select an existing Album / Group.');
      onSaved('Error: Select an existing Album / Group.');
      return;
    }

    const total = pendingFiles.length;
    const uploadedItems: Array<Record<string, unknown>> = [];
    const targetAlb = mediaAlbums.find((a) => a.id === selectedTargetAlbumId);
    const groupCategory = uploadMode === 'existing' ? targetAlb?.category || 'Evangelism' : newAlbumForm.category;
    const groupDate = uploadMode === 'existing' ? targetAlb?.album_date || today : newAlbumForm.album_date;

    for (let i = 0; i < pendingFiles.length; i += 3) {
      const batch = pendingFiles.slice(i, i + 3);
      setUploadingProgress(
        `Compressing & uploading ${Math.min(i + batch.length, total)} of ${total} photos to Cloudinary...`
      );
      const results = await Promise.all(
        batch.map((file) => uploadMediaDirectToCloudinary(file, 'media-gallery'))
      );
      for (let j = 0; j < results.length; j++) {
        const res = results[j];
        const file = batch[j];
        if (res.ok) {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
          uploadedItems.push({
            title: cleanName || `Photo ${uploadedItems.length + 1}`,
            category: groupCategory,
            media_type: 'image',
            media_url: res.url,
            cloudinary_public_id: res.publicId,
            caption: '',
            media_date: groupDate,
            visibility: photoUploadVisibility,
            allow_download: photoAllowDownload,
            allow_share: photoAllowShare,
            width: res.width,
            height: res.height,
            file_bytes: res.bytes,
            format: res.format,
            compression_summary: res.compressionSummary,
          });
        } else {
          setUploadingProgress('');
          const errMsg = `Error: Upload failed on "${file.name}" — ${res.error}`;
          setPhotoInlineMsg(errMsg);
          onSaved(errMsg);
          return;
        }
      }
    }

    setUploadingProgress('Saving compressed photos in Neon...');
    const saveRes = await fetch('/api/admin/media-bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        album_id: uploadMode === 'existing' ? selectedTargetAlbumId : null,
        new_album: uploadMode === 'new' ? newAlbumForm : undefined,
        items: uploadedItems,
      }),
    });
    setUploadingProgress('');

    if (!saveRes.ok) {
      const errData = await saveRes.json().catch(() => ({}));
      const errMsg = `Error: ${errData.error || 'Could not save uploaded photos.'}`;
      setPhotoInlineMsg(errMsg);
      onSaved(errMsg);
      return;
    }

    const savedData = await saveRes.json();
    setPendingFiles([]);
    if (uploadMode === 'new') {
      setNewAlbumForm({
        title: '',
        description: '',
        event_name: '',
        album_date: today,
        category: 'Evangelism',
        visibility: 'unpublished',
        allow_share: true,
        allow_download: true,
      });
    }
    if (savedData.albumId) {
      setOpenAlbumId(savedData.albumId);
    }
    await refresh();
    const okMsg = `${savedData.insertedCount} compressed photo(s) uploaded and saved cleanly.`;
    setPhotoInlineMsg(okMsg);
    onSaved(okMsg);
  };

  // DIRECT CLOUDINARY VIDEO UPLOAD + AUTOMATIC TRANSCODING/COMPRESSION
  const handleDirectVideoUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setVideoInlineMsg('');
    if (videoFiles.length === 0) {
      setVideoInlineMsg('Error: Select an MP4, MOV, or WebM video file first.');
      onSaved('Error: Select an MP4, MOV, or WebM video file first.');
      return;
    }

    const uploadedVideos: Array<Record<string, unknown>> = [];
    for (let i = 0; i < videoFiles.length; i++) {
      const f = videoFiles[i];
      setVideoUploadStatus(`Uploading & compressing video ${i + 1} of ${videoFiles.length}: ${f.name}`);
      setVideoUploadPct(0);

      const res = await uploadMediaDirectToCloudinary(f, 'media-gallery', (pct) => {
        setVideoUploadPct(pct);
      });
      if (!res.ok) {
        setVideoUploadStatus('');
        setVideoUploadPct(null);
        const errMsg = `Error: Video upload failed (${f.name}) — ${res.error}`;
        setVideoInlineMsg(errMsg);
        onSaved(errMsg);
        return;
      }

      const fallbackTitle = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      uploadedVideos.push({
        title:
          videoFiles.length === 1 && videoFormMeta.title.trim()
            ? videoFormMeta.title.trim()
            : videoFormMeta.title.trim()
            ? `${videoFormMeta.title.trim()} (${i + 1})`
            : fallbackTitle || `CTGM Video ${i + 1}`,
        category: videoFormMeta.category,
        media_type: 'video',
        media_url: res.url,
        thumbnail_url:
          (i === 0 ? videoFormMeta.thumbnail_url : '') || getCloudinaryVideoThumbnailUrl(res.url),
        cloudinary_public_id: res.publicId,
        platform: 'Cloudinary Optimized MP4',
        caption: videoFormMeta.caption.trim() || null,
        media_date: videoFormMeta.media_date,
        visibility: videoFormMeta.visibility,
        allow_download: videoFormMeta.allow_download,
        allow_share: videoFormMeta.allow_share,
        processing_status: 'ready',
        compression_summary: 'H.264 MP4 compressed (360p/480p/720p/1080p adaptive without upscaling)',
        duration_seconds: res.duration,
        width: res.width,
        height: res.height,
        file_bytes: res.bytes,
        format: res.format,
      });
    }

    setVideoUploadStatus('Saving compressed video metadata & playback variants to Neon...');
    const saveRes = await fetch('/api/admin/media-bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: uploadedVideos }),
    });
    setVideoUploadStatus('');
    setVideoUploadPct(null);

    if (!saveRes.ok) {
      const errData = await saveRes.json().catch(() => ({}));
      const errMsg = `Error: ${errData.error || 'Could not save uploaded video.'}`;
      setVideoInlineMsg(errMsg);
      onSaved(errMsg);
      return;
    }

    setVideoFiles([]);
    setVideoFormMeta({
      title: '',
      category: 'Conferences',
      caption: '',
      media_date: today,
      visibility: 'unpublished',
      allow_download: true,
      allow_share: true,
      thumbnail_url: '',
    });
    await refresh();
    const okMsg = `${uploadedVideos.length} video(s) uploaded, compressed, and saved with automatic thumbnails.`;
    setVideoInlineMsg(okMsg);
    onSaved(okMsg);
  };

  const runBulkAction = async (
    action:
      | 'publish'
      | 'unpublish'
      | 'enable_download'
      | 'disable_download'
      | 'enable_share'
      | 'disable_share'
      | 'move_album'
      | 'delete'
  ) => {
    if (selectedItemIds.length === 0) return;
    const res = await fetch('/api/admin/media-bulk', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        item_ids: selectedItemIds,
        album_id: action === 'move_album' ? bulkMoveAlbumId || null : undefined,
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Bulk media update failed.');
      return;
    }
    setSelectedItemIds([]);
    await refresh();
    onSaved('Selected media items updated cleanly.');
  };

  const changeAlbumVisibility = async (album: MediaAlbumItem, visibility: MediaVisibilityStatus) => {
    const isPub = visibility === 'published' || visibility === 'members_only';
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'media_albums',
        id: album.id,
        payload: {
          visibility,
          is_published: isPub,
          updated_at: new Date().toISOString(),
        },
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Could not update album visibility.');
      return;
    }
    await refresh();
    onSaved(`Album "${album.title}" visibility changed to ${VISIBILITY_LABELS[visibility]}.`);
  };

  const toggleSingleShare = async (item: MediaGalleryItem) => {
    const next = item.allow_share === false;
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'media_gallery',
        id: item.id,
        payload: { allow_share: next },
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Could not update sharing permission.');
      return;
    }
    await refresh();
    onSaved(`Sharing ${next ? 'ENABLED' : 'DISABLED'} for "${item.title}".`);
  };

  const copySharePath = async (path: string, label: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const fullUrl = `${origin}${path}`;
    try {
      await navigator.clipboard?.writeText(fullUrl);
      onSaved(`Copied permanent share link for ${label}: ${fullUrl}`);
    } catch {
      onSaved(`Share link: ${fullUrl}`);
    }
  };

  const toggleSingleItemPublish = async (item: MediaGalleryItem) => {
    const nextPub = !item.is_published;
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'media_gallery',
        id: item.id,
        payload: {
          is_published: nextPub,
          visibility: nextPub ? 'published' : 'unpublished',
        },
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Could not update visibility.');
      return;
    }
    await refresh();
    onSaved(`"${item.title}" is now ${nextPub ? 'PUBLISHED' : 'UNPUBLISHED DRAFT'}.`);
  };

  const toggleSingleDownload = async (item: MediaGalleryItem) => {
    const next = item.allow_download === false;
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'media_gallery',
        id: item.id,
        payload: { allow_download: next },
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Could not update download permission.');
      return;
    }
    await refresh();
    onSaved(`Downloads ${next ? 'ENABLED' : 'DISABLED'} for "${item.title}".`);
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setSubTab('photos');
            setSelectedItemIds([]);
          }}
          className={`px-4 py-2 rounded border font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
            subTab === 'photos' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" /> Photos &amp; Albums ({imageItems.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('videos');
            setSelectedItemIds([]);
          }}
          className={`px-4 py-2 rounded border font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
            subTab === 'videos' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
          }`}
        >
          <Film className="w-3.5 h-3.5" /> Video Uploads &amp; Links ({videoItems.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('sermons')}
          className={`px-4 py-2 rounded border font-semibold cursor-pointer ${
            subTab === 'sermons' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
          }`}
        >
          Sermons Library ({sermons.length})
        </button>
      </div>

      {/* SHARED EDIT ITEM MODAL */}
      {editingItem && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const isVid = editingItem.media_type === 'video';
            const res = await fetch('/api/admin/resource', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                table: 'media_gallery',
                id: editingItem.id,
                payload: {
                  title: editingItem.title,
                  caption: editingItem.caption,
                  category: editingItem.category,
                  media_date: editingItem.media_date,
                  album_id: editingItem.album_id || null,
                  media_url: editingItem.media_url,
                  thumbnail_url: editingItem.thumbnail_url || null,
                  visibility: editingItem.visibility || (editingItem.is_published ? 'published' : 'unpublished'),
                  allow_download: editingItem.allow_download !== false,
                  allow_share: editingItem.allow_share !== false,
                  video_variants: isVid
                    ? buildVideoVariantsForMetadata(editingItem.media_url, editingItem.height)
                    : undefined,
                },
              }),
            });
            if (!res.ok) {
              await reportError(res, 'Could not update media details.');
              return;
            }
            setEditingItem(null);
            await refresh();
            onSaved('Media item details & permissions saved.');
          }}
          className="border-2 rounded p-5 ctgm-surface space-y-3"
          style={{ borderColor: 'var(--ctgm-accent)' }}
        >
          <div className="font-semibold text-sm">
            Edit {editingItem.media_type === 'video' ? 'Video' : 'Photo'} Details, Visibility &amp; Download Settings
          </div>
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            {editingItem.media_type === 'video' ? (
              <video
                src={
                  buildVideoVariantsForMetadata(editingItem.media_url, editingItem.height).compressed ||
                  editingItem.media_url
                }
                poster={
                  optimizeCloudinaryUrl(editingItem.thumbnail_url, { width: 480 }) ||
                  getCloudinaryVideoThumbnailUrl(editingItem.media_url, 480)
                }
                controls
                className="w-56 h-36 bg-black rounded border shrink-0"
              />
            ) : (
              <img
                src={optimizeCloudinaryUrl(editingItem.media_url, { width: 400 })}
                alt={editingItem.title}
                className="w-36 h-28 object-cover rounded border shrink-0"
              />
            )}

            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
              <input
                type="text"
                required
                placeholder="Title"
                value={editingItem.title}
                onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface"
              />
              <input
                type="date"
                value={editingItem.media_date}
                onChange={(e) => setEditingItem({ ...editingItem, media_date: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface font-mono-data"
              />
              <select
                value={editingItem.category}
                onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface"
              >
                {MEDIA_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={editingItem.visibility || (editingItem.is_published ? 'published' : 'unpublished')}
                onChange={(e) => {
                  const v = e.target.value as MediaVisibilityStatus;
                  setEditingItem({
                    ...editingItem,
                    visibility: v,
                    is_published: v === 'published' || v === 'members_only',
                  });
                }}
                className="px-3 py-2 rounded border ctgm-surface"
              >
                {(Object.keys(VISIBILITY_LABELS) as MediaVisibilityStatus[]).map((v) => (
                  <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
                ))}
              </select>
              {editingItem.media_type === 'image' && (
                <select
                  value={editingItem.album_id || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, album_id: e.target.value || null })}
                  className="px-3 py-2 rounded border ctgm-surface"
                >
                  <option value="">No Album (Ungrouped)</option>
                  {mediaAlbums.map((alb) => (
                    <option key={alb.id} value={alb.id}>{alb.title}</option>
                  ))}
                </select>
              )}
              <label className="flex items-center gap-2 px-3 py-2 rounded border ctgm-surface-alt cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingItem.allow_download !== false}
                  onChange={(e) => setEditingItem({ ...editingItem, allow_download: e.target.checked })}
                />
                <span>Allow Downloads (Optimized High Quality)</span>
              </label>
              <label className="flex items-center gap-2 px-3 py-2 rounded border ctgm-surface-alt cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingItem.allow_share !== false}
                  onChange={(e) => setEditingItem({ ...editingItem, allow_share: e.target.checked })}
                />
                <span>Allow Smart Sharing Link</span>
              </label>
              <input
                type="text"
                placeholder="Description / Caption"
                value={editingItem.caption || ''}
                onChange={(e) => setEditingItem({ ...editingItem, caption: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded border ctgm-surface"
              />
            </div>
          </div>

          <CustomShareLinkEditor
            entityType={editingItem.media_type === 'video' ? 'video' : 'photo'}
            entityId={editingItem.id}
            title={editingItem.title}
            description={editingItem.caption}
            thumbnailUrl={
              editingItem.media_type === 'video'
                ? optimizeCloudinaryUrl(editingItem.thumbnail_url, { width: 640 }) ||
                  getCloudinaryVideoThumbnailUrl(editingItem.media_url, 640)
                : optimizeCloudinaryUrl(editingItem.media_url, { width: 640 })
            }
            visibility={editingItem.visibility || (editingItem.is_published ? 'published' : 'unpublished')}
            initialSlug={editingItem.custom_slug}
            onUpdated={async (newSlug, msg) => {
              setEditingItem((prev) => (prev ? { ...prev, custom_slug: newSlug } : null));
              await refresh();
              onSaved(msg);
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            {editingItem.media_type === 'image' ? (
              <label className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {replacingMedia ? 'Uploading...' : 'Replace Image File'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setReplacingMedia(true);
                    const up = await uploadFileToMediaStorage(f, 'media-gallery');
                    setReplacingMedia(false);
                    if (up.ok) setEditingItem((p) => (p ? { ...p, media_url: up.url } : null));
                    else onSaved(`Error: ${up.error}`);
                  }}
                  className="hidden"
                />
              </label>
            ) : (
              <label className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {replacingMedia ? 'Uploading Thumbnail...' : 'Upload Custom Video Thumbnail'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    setReplacingMedia(true);
                    const up = await uploadFileToMediaStorage(f, 'media-gallery');
                    setReplacingMedia(false);
                    if (up.ok) setEditingItem((p) => (p ? { ...p, thumbnail_url: up.url } : null));
                    else onSaved(`Error: ${up.error}`);
                  }}
                  className="hidden"
                />
              </label>
            )}
            <button type="submit" disabled={replacingMedia} className="px-4 py-1.5 rounded ctgm-btn-primary font-semibold cursor-pointer">
              Save Changes
            </button>
            <button type="button" onClick={() => setEditingItem(null)} className="px-4 py-1.5 rounded border ctgm-surface cursor-pointer">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: PHOTOS & ALBUMS */}
      {subTab === 'photos' && (
        <div className="space-y-6">
          <div className="ctgm-surface-alt border rounded p-3.5 text-xs">
            <strong>Automatic Photo Compression &amp; Downloads:</strong> Uploaded photos are compressed (`q_auto`, capped at `2000px`) on Cloudinary, placed in the chosen visibility state, and served with a crisp download button when enabled.
          </div>

          <form ref={uploadFormRef} onSubmit={handleBulkPhotoUpload} className="ctgm-surface border rounded p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif-editorial text-2xl font-semibold flex items-center gap-2">
                <FolderPlus className="w-5 h-5" /> Bulk Upload Compressed Photos
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUploadMode('new')}
                  className={`px-3 py-1.5 rounded border font-semibold cursor-pointer ${
                    uploadMode === 'new' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface-alt'
                  }`}
                >
                  Create New Group
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('existing')}
                  className={`px-3 py-1.5 rounded border font-semibold cursor-pointer ${
                    uploadMode === 'existing' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface-alt'
                  }`}
                >
                  Add to Existing Group ({mediaAlbums.length})
                </button>
              </div>
            </div>

            {uploadMode === 'new' ? (
              <div className="space-y-3 ctgm-surface-alt border rounded p-4">
                <div className="flex flex-wrap gap-1.5 items-center">
                  <span className="ctgm-muted mr-1">Quick Examples:</span>
                  {ALBUM_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewAlbumForm((p) => ({ ...p, title: preset }))}
                      className="px-2.5 py-1 rounded border ctgm-surface hover:underline cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Group / Album Title"
                    value={newAlbumForm.title}
                    onChange={(e) => setNewAlbumForm({ ...newAlbumForm, title: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface"
                  />
                  <select
                    value={newAlbumForm.category}
                    onChange={(e) => setNewAlbumForm({ ...newAlbumForm, category: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface"
                  >
                    {MEDIA_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={newAlbumForm.album_date}
                    onChange={(e) => setNewAlbumForm({ ...newAlbumForm, album_date: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface font-mono-data"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Album Description"
                  value={newAlbumForm.description}
                  onChange={(e) => setNewAlbumForm({ ...newAlbumForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded border ctgm-surface"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Event or Activity Name (e.g. Kisumu Crusade 2026)"
                    value={newAlbumForm.event_name}
                    onChange={(e) => setNewAlbumForm({ ...newAlbumForm, event_name: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface"
                  />
                  <select
                    required
                    value={newAlbumForm.visibility}
                    onChange={(e) =>
                      setNewAlbumForm({
                        ...newAlbumForm,
                        visibility: e.target.value as MediaVisibilityStatus,
                      })
                    }
                    className="px-3 py-2 rounded border ctgm-surface font-semibold"
                  >
                    <option value="published">Visibility: Public (Everyone)</option>
                    <option value="members_only">Visibility: Members Only (Sign-in Required)</option>
                    <option value="leaders_only">Visibility: Leaders Only</option>
                    <option value="unpublished">Visibility: Draft / Unpublished</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAlbumForm.allow_share}
                      onChange={(e) => setNewAlbumForm({ ...newAlbumForm, allow_share: e.target.checked })}
                    />
                    <span>Allow Group Share Link</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAlbumForm.allow_download}
                      onChange={(e) => setNewAlbumForm({ ...newAlbumForm, allow_download: e.target.checked })}
                    />
                    <span>Allow Photo &amp; Album Downloads</span>
                  </label>
                </div>
              </div>
            ) : (
              <div>
                <label className="block font-medium mb-1">Choose Existing Photo Album / Group</label>
                <select
                  required
                  value={selectedTargetAlbumId}
                  onChange={(e) => setSelectedTargetAlbumId(e.target.value)}
                  className="w-full px-3 py-2 rounded border ctgm-surface"
                >
                  <option value="">-- Select Album --</option>
                  {mediaAlbums.map((alb) => (
                    <option key={alb.id} value={alb.id}>
                      {alb.title} ({alb.album_date} · {alb.is_published ? 'Published' : 'Private'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Initial Photo Visibility</label>
                <select
                  value={photoUploadVisibility}
                  onChange={(e) => setPhotoUploadVisibility(e.target.value as MediaVisibilityStatus)}
                  className="w-full px-3 py-2 rounded border ctgm-surface"
                >
                  {(Object.keys(VISIBILITY_LABELS) as MediaVisibilityStatus[]).map((v) => (
                    <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 px-3 py-2 rounded border ctgm-surface-alt cursor-pointer self-end">
                <input
                  type="checkbox"
                  checked={photoAllowDownload}
                  onChange={(e) => setPhotoAllowDownload(e.target.checked)}
                />
                <span>Allow Downloads for These Photos</span>
              </label>
              <label className="flex items-center gap-2 px-3 py-2 rounded border ctgm-surface-alt cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={photoAllowShare}
                  onChange={(e) => setPhotoAllowShare(e.target.checked)}
                />
                <span>Allow Individual Photo Sharing</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
                <Upload className="w-4 h-4" />
                {pendingFiles.length > 0
                  ? `${pendingFiles.length} Photos Selected`
                  : 'Select Photos (JPG, PNG, WebP)'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = '';
                    setPendingFiles(files);
                  }}
                  className="hidden"
                />
              </label>

              <button
                type="submit"
                disabled={Boolean(uploadingProgress) || pendingFiles.length === 0}
                className="px-5 py-2.5 rounded ctgm-btn-accent font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {uploadingProgress || `Upload & Compress ${pendingFiles.length || ''} Photos`}
              </button>
            </div>
            {photoInlineMsg && (
              <div
                className={`p-3 rounded border text-xs font-medium ${
                  photoInlineMsg.startsWith('Error:')
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                }`}
              >
                {photoInlineMsg}
              </div>
            )}
          </form>

          {/* Albums Listing */}
          <div className="ctgm-surface border rounded p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif-editorial text-xl font-semibold">
                Photo Groups &amp; Albums ({mediaAlbums.length})
              </h3>
              {openAlbumId && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenAlbumId(null);
                    setSelectedItemIds([]);
                  }}
                  className="underline font-semibold cursor-pointer"
                >
                  Show All Albums &amp; Photos
                </button>
              )}
            </div>

            {mediaAlbums.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {mediaAlbums.map((alb) => {
                  const albPhotos = imageItems.filter((p) => p.album_id === alb.id);
                  const albPubCount = albPhotos.filter((p) => p.is_published).length;
                  const coverSrc = alb.cover_url || albPhotos[0]?.media_url || null;
                  const albVisibility: MediaVisibilityStatus =
                    alb.visibility || (alb.is_published ? 'published' : 'unpublished');
                  const badgeStyle =
                    albVisibility === 'published'
                      ? 'bg-emerald-100 text-emerald-800'
                      : albVisibility === 'members_only'
                      ? 'bg-sky-100 text-sky-900'
                      : albVisibility === 'leaders_only'
                      ? 'bg-purple-100 text-purple-900'
                      : 'bg-amber-100 text-amber-800';
                  return (
                    <div
                      key={alb.id}
                      className={`ctgm-surface-alt border rounded overflow-hidden flex flex-col ${
                        openAlbumId === alb.id ? 'ring-2 ring-[#8B6F3E]' : ''
                      }`}
                    >
                      {coverSrc ? (
                        <img
                          src={optimizeCloudinaryUrl(coverSrc, { width: 640 })}
                          alt={alb.title}
                          className="w-full h-36 object-cover border-b"
                          style={{ borderColor: 'var(--ctgm-border)' }}
                        />
                      ) : (
                        <div className="w-full h-36 ctgm-surface border-b flex items-center justify-center ctgm-muted gap-1.5" style={{ borderColor: 'var(--ctgm-border)' }}>
                          <ImageIcon className="w-4 h-4" /> No Cover Photo Yet
                        </div>
                      )}
                      <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-mono-data text-[11px] ctgm-muted">
                                {alb.album_date} · {alb.category}
                                {alb.event_name ? ` · ${alb.event_name}` : ''}
                              </div>
                              <div className="font-serif-editorial text-lg font-semibold">{alb.title}</div>
                            </div>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase shrink-0 ${badgeStyle}`}>
                              {albVisibility === 'members_only'
                                ? 'Members'
                                : albVisibility === 'leaders_only'
                                ? 'Leaders'
                                : albVisibility === 'published'
                                ? 'Public'
                                : 'Draft'}
                            </span>
                          </div>
                          {alb.description && <p className="ctgm-muted line-clamp-2">{alb.description}</p>}
                          <div className="ctgm-muted font-mono-data">
                            {albPhotos.length} total ({albPubCount} active) · DL:{' '}
                            <strong>{alb.allow_download !== false ? 'On' : 'Off'}</strong> · Share:{' '}
                            <strong>{alb.allow_share !== false ? 'On' : 'Off'}</strong>
                          </div>
                        </div>
                        <div className="space-y-2 pt-1">
                          {canManageMedia && (
                            <select
                              aria-label={`Change visibility for ${alb.title}`}
                              value={albVisibility}
                              onChange={(e) => changeAlbumVisibility(alb, e.target.value as MediaVisibilityStatus)}
                              className="w-full px-2.5 py-1.5 rounded border ctgm-surface font-semibold"
                            >
                              {(Object.keys(VISIBILITY_LABELS) as MediaVisibilityStatus[]).map((v) => (
                                <option key={v} value={v}>
                                  {VISIBILITY_LABELS[v]}
                                </option>
                              ))}
                            </select>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenAlbumId(alb.id);
                                setSelectedItemIds([]);
                              }}
                              className="px-2.5 py-1 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FolderOpen className="w-3 h-3" /> Open Photos
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUploadMode('existing');
                                setSelectedTargetAlbumId(alb.id);
                                uploadFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }}
                              className="px-2.5 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
                            >
                              + Add Photos
                            </button>
                            {alb.allow_share !== false && (
                              <button
                                type="button"
                                onClick={() => copySharePath(`/media/album/${alb.custom_slug || alb.id}`, alb.title)}
                                className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Share2 className="w-3 h-3" /> Copy Link
                              </button>
                            )}
                            <a
                              href={`/media/album/${alb.custom_slug || alb.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" /> View
                            </a>
                            {canManageMedia && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditingAlbum({ ...alb })}
                                  className="px-2.5 py-1 rounded border ctgm-surface cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                onClick={async () => {
                                  const res = await fetch(`/api/admin/resource?table=media_albums&id=${alb.id}`, {
                                    method: 'DELETE',
                                  });
                                  if (res.ok) {
                                    if (openAlbumId === alb.id) setOpenAlbumId(null);
                                    await refresh();
                                    onSaved('Album deleted cleanly.');
                                  } else {
                                    await reportError(res, 'Could not delete album.');
                                  }
                                }}
                                  className="px-2 py-1 rounded text-red-600 cursor-pointer ml-auto"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="ctgm-muted">No photo groups yet. Use the form above to create one.</p>
            )}

            {/* Inline Album Editor */}
            {editingAlbum && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/resource', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      table: 'media_albums',
                      id: editingAlbum.id,
                      payload: {
                        title: editingAlbum.title,
                        description: editingAlbum.description,
                        event_name: editingAlbum.event_name || null,
                        album_date: editingAlbum.album_date,
                        category: editingAlbum.category,
                        cover_url: editingAlbum.cover_url || null,
                        visibility: editingAlbum.visibility || (editingAlbum.is_published ? 'published' : 'unpublished'),
                        is_published:
                          (editingAlbum.visibility || (editingAlbum.is_published ? 'published' : 'unpublished')) ===
                            'published' ||
                          editingAlbum.visibility === 'members_only',
                        allow_share: editingAlbum.allow_share !== false,
                        allow_download: editingAlbum.allow_download !== false,
                        updated_at: new Date().toISOString(),
                      },
                    }),
                  });
                  if (!res.ok) {
                    await reportError(res, 'Could not update album.');
                    return;
                  }
                  setEditingAlbum(null);
                  await refresh();
                  onSaved('Album and cover thumbnail updated.');
                }}
                className="border rounded p-4 ctgm-surface space-y-3"
              >
                <div className="font-semibold">Edit Album &amp; Cover Thumbnail: {editingAlbum.title}</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={editingAlbum.title}
                    onChange={(e) => setEditingAlbum({ ...editingAlbum, title: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface"
                  />
                  <select
                    value={editingAlbum.category}
                    onChange={(e) => setEditingAlbum({ ...editingAlbum, category: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface"
                  >
                    {MEDIA_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={editingAlbum.album_date}
                    onChange={(e) => setEditingAlbum({ ...editingAlbum, album_date: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface font-mono-data"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Album Description"
                  value={editingAlbum.description || ''}
                  onChange={(e) => setEditingAlbum({ ...editingAlbum, description: e.target.value })}
                  className="w-full px-3 py-2 rounded border ctgm-surface"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Event / Activity Name"
                    value={editingAlbum.event_name || ''}
                    onChange={(e) => setEditingAlbum({ ...editingAlbum, event_name: e.target.value })}
                    className="px-3 py-2 rounded border ctgm-surface"
                  />
                  <select
                    value={editingAlbum.visibility || (editingAlbum.is_published ? 'published' : 'unpublished')}
                    onChange={(e) => {
                      const v = e.target.value as MediaVisibilityStatus;
                      setEditingAlbum({
                        ...editingAlbum,
                        visibility: v,
                        is_published: v === 'published' || v === 'members_only',
                      });
                    }}
                    className="px-3 py-2 rounded border ctgm-surface font-semibold"
                  >
                    {(Object.keys(VISIBILITY_LABELS) as MediaVisibilityStatus[]).map((v) => (
                      <option key={v} value={v}>
                        {VISIBILITY_LABELS[v]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingAlbum.allow_share !== false}
                      onChange={(e) => setEditingAlbum({ ...editingAlbum, allow_share: e.target.checked })}
                    />
                    <span>Allow Group Album Share Link</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingAlbum.allow_download !== false}
                      onChange={(e) => setEditingAlbum({ ...editingAlbum, allow_download: e.target.checked })}
                    />
                    <span>Allow Album &amp; Photo Downloads</span>
                  </label>
                </div>

                <div className="ctgm-surface-alt border rounded p-3 space-y-2.5">
                  <div className="font-semibold">Album Cover Thumbnail (Auto-falls back to 1st photo if blank)</div>
                  <div className="flex flex-wrap items-center gap-3">
                    {(editingAlbum.cover_url || imageItems.find((p) => p.album_id === editingAlbum.id)?.media_url) && (
                      <img
                        src={optimizeCloudinaryUrl(
                          editingAlbum.cover_url || imageItems.find((p) => p.album_id === editingAlbum.id)?.media_url,
                          { width: 320 }
                        )}
                        alt="Album cover preview"
                        className="w-24 h-16 object-cover rounded border"
                      />
                    )}
                    <label className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" /> {uploadingCover ? 'Uploading Cover...' : 'Upload Custom Cover'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setUploadingCover(true);
                          const up = await uploadFileToMediaStorage(f, 'media-gallery');
                          setUploadingCover(false);
                          if (up.ok) setEditingAlbum((a) => (a ? { ...a, cover_url: up.url } : null));
                          else onSaved(`Error: ${up.error}`);
                        }}
                        className="hidden"
                      />
                    </label>
                    {editingAlbum.cover_url && (
                      <button
                        type="button"
                        onClick={() => setEditingAlbum({ ...editingAlbum, cover_url: null })}
                        className="px-3 py-1.5 rounded border border-red-300 text-red-700 cursor-pointer"
                      >
                        Reset to 1st Photo
                      </button>
                    )}
                  </div>
                </div>

                <CustomShareLinkEditor
                  entityType="album"
                  entityId={editingAlbum.id}
                  title={editingAlbum.title}
                  description={editingAlbum.description}
                  thumbnailUrl={optimizeCloudinaryUrl(
                    editingAlbum.cover_url || imageItems.find((p) => p.album_id === editingAlbum.id)?.media_url,
                    { width: 640 }
                  )}
                  visibility={editingAlbum.visibility || (editingAlbum.is_published ? 'published' : 'unpublished')}
                  initialSlug={editingAlbum.custom_slug}
                  onUpdated={async (newSlug, msg) => {
                    setEditingAlbum((prev) => (prev ? { ...prev, custom_slug: newSlug } : null));
                    await refresh();
                    onSaved(msg);
                  }}
                />

                <div className="flex gap-2">
                  <button type="submit" disabled={uploadingCover} className="px-4 py-1.5 rounded ctgm-btn-primary font-semibold cursor-pointer">
                    Save Album Changes
                  </button>
                  <button type="button" onClick={() => setEditingAlbum(null)} className="px-4 py-1.5 rounded border cursor-pointer">
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Photo Management Grid */}
          <div className="ctgm-surface border rounded p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-serif-editorial text-xl font-semibold">
                {openAlbumId
                  ? `Photos in "${mediaAlbums.find((a) => a.id === openAlbumId)?.title || 'Album'}"`
                  : 'Photo Management & Download Permissions'}{' '}
                ({filteredPhotos.length})
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'unpublished', 'published'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setVisibilityFilter(f)}
                    className={`px-3 py-1 rounded border capitalize font-semibold cursor-pointer ${
                      visibilityFilter === f ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface-alt'
                    }`}
                  >
                    {f === 'unpublished' ? 'Drafts / Private' : f}
                  </button>
                ))}
                {filteredPhotos.length > 0 && canManageMedia && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedItemIds.length === filteredPhotos.length) {
                        setSelectedItemIds([]);
                      } else {
                        setSelectedItemIds(filteredPhotos.map((p) => p.id));
                      }
                    }}
                    className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
                  >
                    {selectedItemIds.length === filteredPhotos.length ? 'Unselect All' : 'Select All'}
                  </button>
                )}
              </div>
            </div>

            {selectedItemIds.length > 0 && canManageMedia && (
              <div className="ctgm-surface-alt border rounded p-3 flex flex-wrap items-center gap-2">
                <span className="font-semibold">{selectedItemIds.length} Selected:</span>
                <button type="button" onClick={() => runBulkAction('publish')} className="px-3 py-1 rounded ctgm-btn-primary font-semibold cursor-pointer">
                  Publish
                </button>
                <button type="button" onClick={() => runBulkAction('unpublish')} className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer">
                  Unpublish
                </button>
                <button type="button" onClick={() => runBulkAction('enable_download')} className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer">
                  Enable Downloads
                </button>
                <button type="button" onClick={() => runBulkAction('disable_download')} className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer">
                  Disable Downloads
                </button>
                <button type="button" onClick={() => runBulkAction('enable_share')} className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer">
                  Enable Sharing
                </button>
                <button type="button" onClick={() => runBulkAction('disable_share')} className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer">
                  Disable Sharing
                </button>
                <select
                  value={bulkMoveAlbumId}
                  onChange={(e) => setBulkMoveAlbumId(e.target.value)}
                  className="px-2.5 py-1 rounded border ctgm-surface"
                >
                  <option value="">Move to Ungrouped</option>
                  {mediaAlbums.map((alb) => (
                    <option key={alb.id} value={alb.id}>{alb.title}</option>
                  ))}
                </select>
                <button type="button" onClick={() => runBulkAction('move_album')} className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer">
                  Move
                </button>
                <button type="button" onClick={() => runBulkAction('delete')} className="px-3 py-1 rounded border border-red-300 text-red-700 font-semibold cursor-pointer ml-auto">
                  Delete
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPhotos.map((ph) => {
                const checked = selectedItemIds.includes(ph.id);
                const albName = mediaAlbums.find((a) => a.id === ph.album_id)?.title;
                const dlAllowed = ph.allow_download !== false;
                return (
                  <div key={ph.id} className="ctgm-surface-alt border rounded overflow-hidden flex flex-col">
                    <div className="relative">
                      <img src={optimizeCloudinaryUrl(ph.media_url, { width: 640 })} alt={ph.title} className="w-full h-44 object-cover" />
                      <span
                        className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          ph.is_published ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                        }`}
                      >
                        {ph.visibility === 'members_only' ? 'Members' : ph.is_published ? 'Published' : 'Private'}
                      </span>
                      {canManageMedia && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedItemIds((prev) =>
                              checked ? prev.filter((id) => id !== ph.id) : [...prev, ph.id]
                            )
                          }
                          className="absolute top-2 left-2 p-1 rounded bg-white/90 text-slate-900 cursor-pointer"
                        >
                          {checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                        </button>
                      )}
                    </div>
                    <div className="p-3 space-y-1.5 flex-1">
                      <div className="font-mono-data text-[10px] ctgm-muted">
                        {ph.media_date} · {albName || ph.category}
                      </div>
                      <div className="font-semibold truncate">{ph.title}</div>
                      <div className="text-[11px] ctgm-muted">
                        Downloads: <strong>{dlAllowed ? 'Allowed' : 'Disabled'}</strong> · Share:{' '}
                        <strong>{ph.allow_share !== false ? 'Allowed' : 'Disabled'}</strong>
                      </div>
                    </div>
                    {canManageMedia && (
                      <div className="px-3 pb-3 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSingleItemPublish(ph)}
                          className="px-2 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {ph.is_published ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {ph.is_published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSingleDownload(ph)}
                          className="px-2 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {dlAllowed ? <Download className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          {dlAllowed ? 'Disable DL' : 'Allow DL'}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSingleShare(ph)}
                          className="px-2 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Share2 className="w-3 h-3" />
                          {ph.allow_share !== false ? 'Disable Share' : 'Allow Share'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingItem({ ...ph })}
                          className="px-2 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(`/api/admin/resource?table=media_gallery&id=${ph.id}`, {
                              method: 'DELETE',
                            });
                            if (res.ok) {
                              await refresh();
                              onSaved('Photo removed.');
                            } else {
                              await reportError(res, 'Could not remove photo.');
                            }
                          }}
                          className="ml-auto text-red-600 px-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {filteredPhotos.length === 0 && (
              <p className="ctgm-muted text-center py-4">No photos match this filter yet.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DIRECT VIDEO UPLOADS, COMPRESSION & DOWNLOAD CONTROLS */}
      {subTab === 'videos' && (
        <div className="space-y-6">
          <div className="ctgm-surface-alt border rounded p-3.5 text-xs">
            <strong>Direct Video Upload &amp; Automatic Compression:</strong> Videos upload straight to Cloudinary (up to 150 MB per video, bypassing serverless payload timeouts) and automatically generate compressed H.264/AAC MP4 streams (`360p`, `480p`, `720p`, `1080p` without upscaling low-res sources) plus video thumbnails.
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleDirectVideoUpload} className="ctgm-surface border rounded p-6 space-y-3">
              <h2 className="font-serif-editorial text-2xl font-semibold flex items-center gap-2">
                <Film className="w-5 h-5" /> Upload Videos (MP4, MOV, WebM)
              </h2>

              <input
                type="text"
                placeholder="Video Title (uses file name if multiple or left blank)"
                value={videoFormMeta.title}
                onChange={(e) => setVideoFormMeta({ ...videoFormMeta, title: e.target.value })}
                className="w-full px-3 py-2 rounded border ctgm-surface"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={videoFormMeta.category}
                  onChange={(e) => setVideoFormMeta({ ...videoFormMeta, category: e.target.value })}
                  className="px-3 py-2 rounded border ctgm-surface"
                >
                  {MEDIA_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={videoFormMeta.media_date}
                  onChange={(e) => setVideoFormMeta({ ...videoFormMeta, media_date: e.target.value })}
                  className="px-3 py-2 rounded border ctgm-surface font-mono-data"
                />
                <select
                  value={videoFormMeta.visibility}
                  onChange={(e) =>
                    setVideoFormMeta({ ...videoFormMeta, visibility: e.target.value as MediaVisibilityStatus })
                  }
                  className="px-3 py-2 rounded border ctgm-surface"
                >
                  {(Object.keys(VISIBILITY_LABELS) as MediaVisibilityStatus[]).map((v) => (
                    <option key={v} value={v}>{VISIBILITY_LABELS[v]}</option>
                  ))}
                </select>
              </div>

              <textarea
                rows={2}
                placeholder="Video description..."
                value={videoFormMeta.caption}
                onChange={(e) => setVideoFormMeta({ ...videoFormMeta, caption: e.target.value })}
                className="w-full px-3 py-2 rounded border ctgm-surface"
              />

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingCustomThumb
                    ? 'Uploading Thumbnail...'
                    : videoFormMeta.thumbnail_url
                    ? 'Custom Thumbnail Ready'
                    : 'Optional Custom Thumbnail'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      setUploadingCustomThumb(true);
                      const up = await uploadFileToMediaStorage(f, 'media-gallery');
                      setUploadingCustomThumb(false);
                      if (up.ok) setVideoFormMeta((p) => ({ ...p, thumbnail_url: up.url }));
                      else onSaved(`Error: ${up.error}`);
                    }}
                    className="hidden"
                  />
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={videoFormMeta.allow_download}
                    onChange={(e) => setVideoFormMeta({ ...videoFormMeta, allow_download: e.target.checked })}
                  />
                  <span>Enable Video Download Button</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={videoFormMeta.allow_share}
                    onChange={(e) => setVideoFormMeta({ ...videoFormMeta, allow_share: e.target.checked })}
                  />
                  <span>Enable Smart Video Share Link</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  {videoFiles.length > 0
                    ? `${videoFiles.length} Video(s) Selected`
                    : 'Choose Video File(s) (MP4, MOV, WebM)'}
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v,.3gp"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = '';
                      setVideoInlineMsg('');
                      setVideoFiles(files);
                    }}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={Boolean(videoUploadStatus) || videoFiles.length === 0}
                  className="px-5 py-2.5 rounded ctgm-btn-accent font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  {videoUploadStatus ? 'Uploading...' : 'Upload & Compress Video'}
                </button>
              </div>

              {videoUploadStatus && (
                <div className="ctgm-surface-alt border rounded p-3 space-y-1.5">
                  <div className="font-semibold">{videoUploadStatus}</div>
                  {videoUploadPct !== null && (
                    <div className="w-full h-2.5 rounded bg-slate-200 overflow-hidden">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${videoUploadPct}%`, backgroundColor: 'var(--ctgm-accent)' }}
                      />
                    </div>
                  )}
                </div>
              )}

              {videoInlineMsg && (
                <div
                  className={`p-3 rounded border text-xs font-medium ${
                    videoInlineMsg.startsWith('Error:')
                      ? 'border-red-300 bg-red-50 text-red-800'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {videoInlineMsg}
                </div>
              )}
            </form>

            {/* Alternative: External YouTube / Facebook Link */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/resource', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    table: 'media_gallery',
                    payload: {
                      ...videoLinkForm,
                      media_type: 'video',
                      visibility: 'published',
                      is_published: true,
                      allow_download: false,
                      allow_share: true,
                    },
                  }),
                });
                if (res.ok) {
                  setVideoLinkForm({
                    title: '',
                    category: 'Conferences',
                    media_url: '',
                    platform: 'YouTube',
                    caption: '',
                    media_date: today,
                  });
                  await refresh();
                  onSaved('External video link added.');
                } else {
                  await reportError(res, 'Could not add video link.');
                }
              }}
              className="ctgm-surface border rounded p-6 space-y-3 h-fit"
            >
              <h2 className="font-serif-editorial text-2xl font-semibold">Alternative: External Video Link</h2>
              <p className="ctgm-muted">
                Link an official YouTube or Facebook broadcast if hosted externally.
              </p>
              <input
                type="text"
                required
                placeholder="Video Title"
                value={videoLinkForm.title}
                onChange={(e) => setVideoLinkForm({ ...videoLinkForm, title: e.target.value })}
                className="w-full px-3 py-2 rounded border ctgm-surface"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={videoLinkForm.category}
                  onChange={(e) => setVideoLinkForm({ ...videoLinkForm, category: e.target.value })}
                  className="px-3 py-2 rounded border ctgm-surface"
                >
                  {MEDIA_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Platform (YouTube)"
                  value={videoLinkForm.platform}
                  onChange={(e) => setVideoLinkForm({ ...videoLinkForm, platform: e.target.value })}
                  className="px-3 py-2 rounded border ctgm-surface"
                />
                <input
                  type="date"
                  value={videoLinkForm.media_date}
                  onChange={(e) => setVideoLinkForm({ ...videoLinkForm, media_date: e.target.value })}
                  className="px-3 py-2 rounded border ctgm-surface font-mono-data"
                />
              </div>
              <input
                type="url"
                required
                placeholder="YouTube or Facebook Video URL"
                value={videoLinkForm.media_url}
                onChange={(e) => setVideoLinkForm({ ...videoLinkForm, media_url: e.target.value })}
                className="w-full px-3 py-2 rounded border ctgm-surface"
              />
              <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
                Save External Video Link
              </button>
            </form>
          </div>

          {/* Video List with Previews, Compression & Download Permissions */}
          <div className="ctgm-surface border rounded p-6 space-y-4">
            <h3 className="font-serif-editorial text-xl font-semibold">
              Manage Uploaded Videos &amp; Permissions ({videoItems.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {videoItems.map((vid) => {
                const isDirect = vid.media_url.includes('res.cloudinary.com') || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(vid.media_url);
                const compressedUrl = buildVideoVariantsForMetadata(vid.media_url, vid.height).compressed || vid.media_url;
                const thumb =
                  optimizeCloudinaryUrl(vid.thumbnail_url, { width: 640 }) ||
                  getCloudinaryVideoThumbnailUrl(vid.media_url, 640);
                const dlAllowed = vid.allow_download !== false;
                return (
                  <div key={vid.id} className="ctgm-surface-alt border rounded p-4 space-y-2.5">
                    {isDirect && (
                      <video
                        src={compressedUrl}
                        poster={thumb || undefined}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-44 bg-black rounded border"
                      />
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono-data text-[10px] ctgm-muted">
                          {vid.media_date} · {vid.category} · {vid.platform || 'Video'}
                        </div>
                        <div className="font-semibold text-sm">{vid.title}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          vid.is_published ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {vid.visibility || (vid.is_published ? 'published' : 'unpublished')}
                      </span>
                    </div>
                    {vid.compression_summary && (
                      <div className="text-[11px] text-emerald-800 font-medium">{vid.compression_summary}</div>
                    )}
                    <div className="text-[11px] ctgm-muted font-mono-data">
                      Permalink: /media/video/{vid.custom_slug || vid.id} · Share:{' '}
                      <strong>{vid.allow_share !== false ? 'Allowed' : 'Disabled'}</strong> · Download:{' '}
                      <strong>{dlAllowed ? 'Allowed' : 'Disabled'}</strong>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => toggleSingleItemPublish(vid)}
                        className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {vid.is_published ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        {vid.is_published ? 'Unpublish' : 'Publish'}
                      </button>
                      {vid.allow_share !== false && (
                        <button
                          type="button"
                          onClick={() => copySharePath(`/media/video/${vid.custom_slug || vid.id}`, vid.title)}
                          className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" /> Copy Share Link
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleSingleShare(vid)}
                        className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        {vid.allow_share !== false ? 'Disable Share' : 'Allow Share'}
                      </button>
                      {isDirect && (
                        <button
                          type="button"
                          onClick={() => toggleSingleDownload(vid)}
                          className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {dlAllowed ? <Download className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          {dlAllowed ? 'Disable DL' : 'Allow DL'}
                        </button>
                      )}
                      <a
                        href={`/media/video/${vid.custom_slug || vid.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Preview
                      </a>
                      <button
                        type="button"
                        onClick={() => setEditingItem({ ...vid })}
                        className="px-2.5 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
                      >
                        Edit / Thumbnail
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/admin/resource?table=media_gallery&id=${vid.id}`, {
                            method: 'DELETE',
                          });
                          if (res.ok) {
                            await refresh();
                            onSaved('Video deleted.');
                          } else {
                            await reportError(res, 'Could not delete video.');
                          }
                        }}
                        className="ml-auto text-red-600 px-2 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {videoItems.length === 0 && (
              <p className="ctgm-muted text-center py-4">No videos uploaded yet.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SERMONS LIBRARY MANAGEMENT */}
      {subTab === 'sermons' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const method = editingSermonId ? 'PATCH' : 'POST';
              const res = await fetch('/api/admin/resource', {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ table: 'sermons', id: editingSermonId, payload: serForm }),
              });
              if (res.ok) {
                setSerForm({
                  ...serForm,
                  title: '',
                  bible_reference: '',
                  description: '',
                  youtube_url: '',
                  facebook_url: '',
                  sermon_notes: '',
                });
                setEditingSermonId(null);
                await refresh();
                onSaved(editingSermonId ? 'Sermon updated.' : 'Sermon published.');
              } else {
                await reportError(res, 'Could not save sermon.');
              }
            }}
            className="ctgm-surface border rounded p-6 space-y-2.5 h-fit"
          >
            <div className="flex justify-between items-center">
              <h2 className="font-serif-editorial text-2xl font-semibold">
                {editingSermonId ? 'Edit Sermon' : `Publish Sermon (${sermons.length})`}
              </h2>
              {editingSermonId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSermonId(null);
                    setSerForm({
                      ...serForm,
                      title: '',
                      bible_reference: '',
                      description: '',
                      youtube_url: '',
                      facebook_url: '',
                      sermon_notes: '',
                    });
                  }}
                  className="underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <input
              type="text"
              required
              placeholder="Sermon Title"
              value={serForm.title}
              onChange={(e) => setSerForm({ ...serForm, title: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                placeholder="Preacher"
                value={serForm.preacher}
                onChange={(e) => setSerForm({ ...serForm, preacher: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface"
              />
              <input
                type="date"
                value={serForm.sermon_date}
                onChange={(e) => setSerForm({ ...serForm, sermon_date: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface font-mono-data"
              />
              <input
                type="text"
                placeholder="Bible Ref"
                value={serForm.bible_reference}
                onChange={(e) => setSerForm({ ...serForm, bible_reference: e.target.value })}
                className="px-3 py-2 rounded border ctgm-surface"
              />
            </div>
            <input
              type="url"
              placeholder="YouTube Link"
              value={serForm.youtube_url}
              onChange={(e) => setSerForm({ ...serForm, youtube_url: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            />
            <input
              type="url"
              placeholder="Facebook Link"
              value={serForm.facebook_url}
              onChange={(e) => setSerForm({ ...serForm, facebook_url: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            />
            <textarea
              rows={2}
              placeholder="Description / Sermon Notes"
              value={serForm.description}
              onChange={(e) => setSerForm({ ...serForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded border ctgm-surface"
            />
            <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
              {editingSermonId ? 'Save Sermon Changes' : 'Publish Sermon'}
            </button>
          </form>

          {canManageMedia && (
            <div className="ctgm-surface border rounded p-5 space-y-2 max-h-96 overflow-y-auto">
              <h3 className="font-serif-editorial text-lg font-semibold">Manage Sermons</h3>
              {sermons.slice(0, 20).map((s: SermonItem) => (
                <div key={s.id} className="ctgm-surface-alt border rounded p-2.5 flex justify-between items-center gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{s.title}</div>
                    <div className="ctgm-muted font-mono-data">
                      {s.sermon_date} · {s.preacher}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSermonId(s.id);
                        setSerForm({
                          title: s.title,
                          preacher: s.preacher,
                          sermon_date: s.sermon_date,
                          bible_reference: s.bible_reference || '',
                          description: s.description || '',
                          youtube_url: s.youtube_url || '',
                          facebook_url: s.facebook_url || '',
                          audio_url: s.audio_url || '',
                          sermon_notes: s.sermon_notes || '',
                          category: s.category || 'General',
                        });
                      }}
                      className="underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/resource?table=sermons&id=${s.id}`, { method: 'DELETE' });
                        if (res.ok) await refresh();
                      }}
                      className="text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <DocumentAttachmentsPanel
        section={subTab === 'sermons' ? 'sermons' : 'media'}
        heading={
          subTab === 'sermons'
            ? 'Sermon Notes, Study Guides & Supporting Documents'
            : 'Media Supporting Documents'
        }
        subtitle="Upload PDF sermon notes, Bible study guides, or media supporting files."
        onSaved={onSaved}
      />
    </div>
  );
}
