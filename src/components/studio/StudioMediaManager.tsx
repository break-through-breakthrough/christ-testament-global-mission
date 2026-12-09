'use client';

import React, { useMemo, useRef, useState } from 'react';
import { CheckSquare, Eye, EyeOff, FolderPlus, FolderOpen, ImageIcon, Pencil, Square, Trash2, Upload } from 'lucide-react';
import { usePortal } from '@/components/PortalContext';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { getNairobiToday } from '@/lib/daily-cycle';
import { canRectifyExisting, hasPermission } from '@/lib/permissions';
import { uploadFileToMediaStorage } from '@/lib/upload-client';
import type { MediaAlbumItem, MediaGalleryItem, SermonItem } from '@/lib/types';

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

export function StudioMediaManager({ onSaved }: { onSaved: (msg: string) => void }) {
  const { sermons, mediaAlbums, media, user, refresh } = usePortal();
  const canRectify = canRectifyExisting(user);
  const canManageMedia = hasPermission(user, 'media.manage') || canRectify;
  const uploadFormRef = useRef<HTMLFormElement | null>(null);
  const today = getNairobiToday();

  const [subTab, setSubTab] = useState<'photos' | 'sermons'>('photos');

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
    album_date: today,
    category: 'Evangelism',
  });
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploadingProgress, setUploadingProgress] = useState('');

  // --- VIDEO LINK ADD FORM ---
  const [videoForm, setVideoForm] = useState({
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
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [bulkMoveAlbumId, setBulkMoveAlbumId] = useState('');

  // Edit single album
  const [editingAlbum, setEditingAlbum] = useState<MediaAlbumItem | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  // Edit single photo
  const [editingPhoto, setEditingPhoto] = useState<MediaGalleryItem | null>(null);
  const [replacingPhoto, setReplacingPhoto] = useState(false);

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

  // BULK CLOUDINARY UPLOAD (Saves initially to private/unpublished area!)
  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingFiles.length === 0) {
      onSaved('Error: Please select one or more photos to upload.');
      return;
    }
    if (uploadMode === 'new' && !newAlbumForm.title.trim()) {
      onSaved('Error: Enter an Album / Group Title before uploading.');
      return;
    }
    if (uploadMode === 'existing' && !selectedTargetAlbumId) {
      onSaved('Error: Select an existing Album / Group.');
      return;
    }

    const total = pendingFiles.length;
    const uploaded: Array<{ title: string; category: string; media_url: string; caption: string; media_date: string }> = [];
    const targetAlb = mediaAlbums.find((a) => a.id === selectedTargetAlbumId);
    const groupCategory = uploadMode === 'existing' ? targetAlb?.category || 'Evangelism' : newAlbumForm.category;
    const groupDate = uploadMode === 'existing' ? targetAlb?.album_date || today : newAlbumForm.album_date;

    for (let i = 0; i < pendingFiles.length; i += 3) {
      const batch = pendingFiles.slice(i, i + 3);
      setUploadingProgress(`Optimizing & uploading ${Math.min(i + batch.length, total)} of ${total} photos to Cloudinary...`);
      const results = await Promise.all(batch.map((file) => uploadFileToMediaStorage(file, 'media-gallery')));
      for (let j = 0; j < results.length; j++) {
        const res = results[j];
        const file = batch[j];
        if (res.ok) {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
          uploaded.push({
            title: cleanName || `Photo ${uploaded.length + 1}`,
            category: groupCategory,
            media_url: res.url,
            caption: '',
            media_date: groupDate,
          });
        } else {
          setUploadingProgress('');
          onSaved(`Error: Upload failed on "${file.name}" — ${res.error}`);
          return;
        }
      }
    }

    setUploadingProgress('Saving photos to Neon Private Management Area...');
    const saveRes = await fetch('/api/admin/media-bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        album_id: uploadMode === 'existing' ? selectedTargetAlbumId : null,
        new_album: uploadMode === 'new' ? newAlbumForm : undefined,
        photos: uploaded,
      }),
    });
    setUploadingProgress('');

    if (!saveRes.ok) {
      await reportError(saveRes, 'Could not save uploaded photos.');
      return;
    }

    const savedData = await saveRes.json();
    setPendingFiles([]);
    if (uploadMode === 'new') {
      setNewAlbumForm({ title: '', description: '', album_date: today, category: 'Evangelism' });
    }
    if (savedData.albumId) {
      setOpenAlbumId(savedData.albumId);
    }
    await refresh();
    onSaved(
      `${savedData.insertedCount} photos uploaded to Cloudinary & saved in the Private Management Area (unpublished). Review and click Publish when ready.`
    );
  };

  const runBulkPhotoAction = async (action: 'publish' | 'unpublish' | 'move_album' | 'delete') => {
    if (selectedPhotoIds.length === 0) return;
    const res = await fetch('/api/admin/media-bulk', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        photo_ids: selectedPhotoIds,
        album_id: action === 'move_album' ? bulkMoveAlbumId || null : undefined,
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Bulk photo update failed.');
      return;
    }
    setSelectedPhotoIds([]);
    await refresh();
    onSaved(
      action === 'publish'
        ? 'Selected photos published to the public gallery.'
        : action === 'unpublish'
        ? 'Selected photos moved to private unpublished management.'
        : action === 'move_album'
        ? 'Selected photos moved to chosen album.'
        : 'Selected photos deleted.'
    );
  };

  const toggleAlbumPublish = async (album: MediaAlbumItem) => {
    const next = !album.is_published;
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'media_albums',
        id: album.id,
        payload: { is_published: next, updated_at: new Date().toISOString() },
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Could not update album publish status.');
      return;
    }
    await refresh();
    onSaved(`Album "${album.title}" is now ${next ? 'PUBLISHED publicly' : 'PRIVATE (Unpublished)'}.`);
  };

  const toggleSinglePhotoPublish = async (photo: MediaGalleryItem) => {
    const next = !photo.is_published;
    const res = await fetch('/api/admin/resource', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        table: 'media_gallery',
        id: photo.id,
        payload: { is_published: next },
      }),
    });
    if (!res.ok) {
      await reportError(res, 'Could not update photo visibility.');
      return;
    }
    await refresh();
    onSaved(`Photo "${photo.title}" is now ${next ? 'PUBLISHED' : 'PRIVATE (Unpublished)'}.`);
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('photos')}
          className={`px-4 py-2 rounded border font-semibold cursor-pointer ${
            subTab === 'photos' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
          }`}
        >
          Photo Albums, Bulk Upload &amp; Gallery Publishing ({imageItems.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('sermons')}
          className={`px-4 py-2 rounded border font-semibold cursor-pointer ${
            subTab === 'sermons' ? 'ctgm-btn-primary border-transparent' : 'ctgm-surface'
          }`}
        >
          Sermons &amp; Video Links ({sermons.length + videoItems.length})
        </button>
      </div>

      {subTab === 'photos' ? (
        <div className="space-y-6">
          {/* Private-First Upload Notice */}
          <div className="ctgm-surface-alt border rounded p-3.5 text-xs">
            <strong>Private Management First:</strong> Newly uploaded photos are saved directly to Cloudinary and placed in your{' '}
            <strong>Private / Unpublished Management Area</strong> in Neon. They do not appear on the public website until an authorized leader clicks{' '}
            <strong>Publish</strong>.
          </div>

          {/* 1. Bulk Photo Upload + Group / Album Creator */}
          <form ref={uploadFormRef} onSubmit={handleBulkUpload} className="ctgm-surface border rounded p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif-editorial text-2xl font-semibold flex items-center gap-2">
                <FolderPlus className="w-5 h-5" /> Bulk Upload Multiple Photos into an Album / Group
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
                    placeholder="Group / Album Title (e.g. Christmas Mission 2026)"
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
                  placeholder="Album Description (what happened during this mission or event)"
                  value={newAlbumForm.description}
                  onChange={(e) => setNewAlbumForm({ ...newAlbumForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded border ctgm-surface"
                />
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

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded border ctgm-surface-alt font-semibold cursor-pointer">
                <Upload className="w-4 h-4" />
                {pendingFiles.length > 0
                  ? `${pendingFiles.length} Photos Selected (Click to Change)`
                  : 'Select Multiple Photos at Once'}
                <input
                  type="file"
                  accept="image/*"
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
                {uploadingProgress || `Upload ${pendingFiles.length || ''} Photos to Private Studio`}
              </button>
            </div>
          </form>

          {/* 2. Photo Albums List */}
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
                    setSelectedPhotoIds([]);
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
                  const albCount = albPhotos.length;
                  const albPubCount = albPhotos.filter((p) => p.is_published).length;
                  const coverSrc = alb.cover_url || albPhotos[0]?.media_url || null;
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
                              </div>
                              <div className="font-serif-editorial text-lg font-semibold">{alb.title}</div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                alb.is_published
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {alb.is_published ? 'Published' : 'Private'}
                            </span>
                          </div>
                          {alb.description && <p className="ctgm-muted line-clamp-2">{alb.description}</p>}
                          <div className="ctgm-muted font-mono-data">
                            {albCount} total ({albPubCount} published)
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenAlbumId(alb.id);
                              setSelectedPhotoIds([]);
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
                          {canManageMedia && (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleAlbumPublish(alb)}
                                className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {alb.is_published ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                {alb.is_published ? 'Unpublish' : 'Publish'}
                              </button>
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
                                    onSaved('Album deleted (existing photos unlinked cleanly).');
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
                  );
                })}
              </div>
            ) : (
              <p className="ctgm-muted">No photo groups yet. Use the form above to create one and bulk upload photos.</p>
            )}

            {/* Inline Album Editor + Cover Thumbnail Picker */}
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
                        album_date: editingAlbum.album_date,
                        category: editingAlbum.category,
                        cover_url: editingAlbum.cover_url || null,
                        is_published: editingAlbum.is_published,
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

                  {imageItems.filter((p) => p.album_id === editingAlbum.id).length > 0 && (
                    <div className="space-y-1">
                      <div className="ctgm-muted">Or select a cover thumbnail from photos in this album:</div>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                        {imageItems
                          .filter((p) => p.album_id === editingAlbum.id)
                          .slice(0, 12)
                          .map((ph) => (
                            <button
                              key={ph.id}
                              type="button"
                              onClick={() => setEditingAlbum({ ...editingAlbum, cover_url: ph.media_url })}
                              className={`rounded overflow-hidden border-2 cursor-pointer ${
                                editingAlbum.cover_url === ph.media_url ? 'border-[#8B6F3E]' : 'border-transparent'
                              }`}
                            >
                              <img
                                src={optimizeCloudinaryUrl(ph.media_url, { width: 160 })}
                                alt={ph.title}
                                className="w-12 h-9 object-cover"
                              />
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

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

          {/* 3. Photo Management & Bulk Publish Grid */}
          <div className="ctgm-surface border rounded p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-serif-editorial text-xl font-semibold">
                  {openAlbumId
                    ? `Photos in "${mediaAlbums.find((a) => a.id === openAlbumId)?.title || 'Album'}"`
                    : 'Private & Published Photo Management'}{' '}
                  ({filteredPhotos.length})
                </h3>
              </div>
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
                    {f === 'unpublished' ? 'Private (Unpublished)' : f}
                  </button>
                ))}
                {filteredPhotos.length > 0 && canManageMedia && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedPhotoIds.length === filteredPhotos.length) {
                        setSelectedPhotoIds([]);
                      } else {
                        setSelectedPhotoIds(filteredPhotos.map((p) => p.id));
                      }
                    }}
                    className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
                  >
                    {selectedPhotoIds.length === filteredPhotos.length ? 'Unselect All' : 'Select All'}
                  </button>
                )}
              </div>
            </div>

            {selectedPhotoIds.length > 0 && canManageMedia && (
              <div className="ctgm-surface-alt border rounded p-3 flex flex-wrap items-center gap-2">
                <span className="font-semibold">{selectedPhotoIds.length} Selected:</span>
                <button
                  type="button"
                  onClick={() => runBulkPhotoAction('publish')}
                  className="px-3 py-1 rounded ctgm-btn-primary font-semibold cursor-pointer"
                >
                  Bulk Publish
                </button>
                <button
                  type="button"
                  onClick={() => runBulkPhotoAction('unpublish')}
                  className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
                >
                  Bulk Unpublish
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
                <button
                  type="button"
                  onClick={() => runBulkPhotoAction('move_album')}
                  className="px-3 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
                >
                  Move Selected
                </button>
                <button
                  type="button"
                  onClick={() => runBulkPhotoAction('delete')}
                  className="px-3 py-1 rounded border border-red-300 text-red-700 font-semibold cursor-pointer ml-auto"
                >
                  Delete Selected
                </button>
              </div>
            )}

            {/* Inline Photo Detail Editor */}
            {editingPhoto && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/resource', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      table: 'media_gallery',
                      id: editingPhoto.id,
                      payload: {
                        title: editingPhoto.title,
                        caption: editingPhoto.caption,
                        category: editingPhoto.category,
                        media_date: editingPhoto.media_date,
                        album_id: editingPhoto.album_id || null,
                        media_url: editingPhoto.media_url,
                        is_published: editingPhoto.is_published,
                      },
                    }),
                  });
                  if (!res.ok) {
                    await reportError(res, 'Could not update photo.');
                    return;
                  }
                  setEditingPhoto(null);
                  await refresh();
                  onSaved('Photo details updated.');
                }}
                className="border rounded p-4 ctgm-surface-alt space-y-3"
              >
                <div className="font-semibold">Edit Photo Details / Replace Image</div>
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <img src={optimizeCloudinaryUrl(editingPhoto.media_url, { width: 400 })} alt={editingPhoto.title} className="w-32 h-24 object-cover rounded border shrink-0" />
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                    <input
                      type="text"
                      required
                      placeholder="Photo Title"
                      value={editingPhoto.title}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, title: e.target.value })}
                      className="px-3 py-2 rounded border ctgm-surface"
                    />
                    <input
                      type="date"
                      value={editingPhoto.media_date}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, media_date: e.target.value })}
                      className="px-3 py-2 rounded border ctgm-surface font-mono-data"
                    />
                    <select
                      value={editingPhoto.category}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, category: e.target.value })}
                      className="px-3 py-2 rounded border ctgm-surface"
                    >
                      {MEDIA_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      value={editingPhoto.album_id || ''}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, album_id: e.target.value || null })}
                      className="px-3 py-2 rounded border ctgm-surface"
                    >
                      <option value="">No Album (Ungrouped)</option>
                      {mediaAlbums.map((alb) => (
                        <option key={alb.id} value={alb.id}>{alb.title}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Description / Caption"
                      value={editingPhoto.caption || ''}
                      onChange={(e) => setEditingPhoto({ ...editingPhoto, caption: e.target.value })}
                      className="sm:col-span-2 px-3 py-2 rounded border ctgm-surface"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-1.5 rounded border ctgm-surface font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> {replacingPhoto ? 'Replacing...' : 'Replace Image File'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        setReplacingPhoto(true);
                        const up = await uploadFileToMediaStorage(f, 'media-gallery');
                        setReplacingPhoto(false);
                        if (up.ok) setEditingPhoto((p) => (p ? { ...p, media_url: up.url } : null));
                        else onSaved(`Error: ${up.error}`);
                      }}
                      className="hidden"
                    />
                  </label>
                  <button type="submit" disabled={replacingPhoto} className="px-4 py-1.5 rounded ctgm-btn-primary font-semibold cursor-pointer">
                    Save Photo Changes
                  </button>
                  <button type="button" onClick={() => setEditingPhoto(null)} className="px-4 py-1.5 rounded border ctgm-surface cursor-pointer">
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPhotos.map((ph) => {
                const checked = selectedPhotoIds.includes(ph.id);
                const albName = mediaAlbums.find((a) => a.id === ph.album_id)?.title;
                return (
                  <div key={ph.id} className="ctgm-surface-alt border rounded overflow-hidden flex flex-col">
                    <div className="relative">
                      <img src={optimizeCloudinaryUrl(ph.media_url, { width: 640 })} alt={ph.title} className="w-full h-44 object-cover" />
                      <span
                        className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          ph.is_published ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                        }`}
                      >
                        {ph.is_published ? 'Published' : 'Private'}
                      </span>
                      {canManageMedia && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPhotoIds((prev) =>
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
                      {ph.caption && <p className="ctgm-muted line-clamp-2">{ph.caption}</p>}
                    </div>
                    {canManageMedia && (
                      <div className="px-3 pb-3 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSinglePhotoPublish(ph)}
                          className="px-2.5 py-1 rounded border ctgm-surface font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {ph.is_published ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {ph.is_published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPhoto({ ...ph })}
                          className="px-2.5 py-1 rounded border ctgm-surface font-semibold cursor-pointer"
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
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Publish / Edit Sermon */}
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
                setSerForm({ ...serForm, title: '', bible_reference: '', description: '', youtube_url: '', facebook_url: '', sermon_notes: '' });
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
                    setSerForm({ ...serForm, title: '', bible_reference: '', description: '', youtube_url: '', facebook_url: '', sermon_notes: '' });
                  }}
                  className="underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <input type="text" required placeholder="Sermon Title" value={serForm.title} onChange={(e) => setSerForm({ ...serForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="text" required placeholder="Preacher" value={serForm.preacher} onChange={(e) => setSerForm({ ...serForm, preacher: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
              <input type="date" value={serForm.sermon_date} onChange={(e) => setSerForm({ ...serForm, sermon_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
              <input type="text" placeholder="Bible Ref" value={serForm.bible_reference} onChange={(e) => setSerForm({ ...serForm, bible_reference: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
            </div>
            <input type="url" placeholder="YouTube Link" value={serForm.youtube_url} onChange={(e) => setSerForm({ ...serForm, youtube_url: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <input type="url" placeholder="Facebook Link" value={serForm.facebook_url} onChange={(e) => setSerForm({ ...serForm, facebook_url: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <textarea rows={2} placeholder="Description / Sermon Notes" value={serForm.description} onChange={(e) => setSerForm({ ...serForm, description: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
            <button type="submit" className="px-4 py-2 rounded ctgm-btn-primary font-semibold cursor-pointer">
              {editingSermonId ? 'Save Sermon Changes' : 'Publish Sermon'}
            </button>
          </form>

          {/* Video Link + Recent Sermons */}
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/resource', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    table: 'media_gallery',
                    payload: { ...videoForm, media_type: 'video', is_published: true },
                  }),
                });
                if (res.ok) {
                  setVideoForm({ title: '', category: 'Conferences', media_url: '', platform: 'YouTube', caption: '', media_date: today });
                  await refresh();
                  onSaved('Video link added.');
                } else {
                  await reportError(res, 'Could not add video link.');
                }
              }}
              className="ctgm-surface border rounded p-6 space-y-2.5"
            >
              <h2 className="font-serif-editorial text-2xl font-semibold">Add Official Video Link ({videoItems.length})</h2>
              <input type="text" required placeholder="Video Title" value={videoForm.title} onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={videoForm.category} onChange={(e) => setVideoForm({ ...videoForm, category: e.target.value })} className="px-3 py-2 rounded border ctgm-surface">
                  {MEDIA_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
                <input type="text" placeholder="Platform (YouTube)" value={videoForm.platform} onChange={(e) => setVideoForm({ ...videoForm, platform: e.target.value })} className="px-3 py-2 rounded border ctgm-surface" />
                <input type="date" value={videoForm.media_date} onChange={(e) => setVideoForm({ ...videoForm, media_date: e.target.value })} className="px-3 py-2 rounded border ctgm-surface font-mono-data" />
              </div>
              <input type="url" required placeholder="YouTube or Facebook Video URL" value={videoForm.media_url} onChange={(e) => setVideoForm({ ...videoForm, media_url: e.target.value })} className="w-full px-3 py-2 rounded border ctgm-surface" />
              <button type="submit" className="px-4 py-2 rounded ctgm-btn-accent font-semibold cursor-pointer">Save Video Link</button>
            </form>

            {canRectify && (
              <div className="ctgm-surface border rounded p-5 space-y-2 max-h-80 overflow-y-auto">
                <h3 className="font-serif-editorial text-lg font-semibold">Manage Sermons</h3>
                {sermons.slice(0, 15).map((s: SermonItem) => (
                  <div key={s.id} className="ctgm-surface-alt border rounded p-2.5 flex justify-between items-center gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{s.title}</div>
                      <div className="ctgm-muted font-mono-data">{s.sermon_date} · {s.preacher}</div>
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
        </div>
      )}
    </div>
  );
}
