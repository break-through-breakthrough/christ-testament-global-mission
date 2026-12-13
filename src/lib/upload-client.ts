'use client';

import type { MediaVideoVariants } from './types';

export interface UploadedMediaResult {
  ok: true;
  url: string;
  publicId?: string;
  resourceType?: 'image' | 'video' | 'raw';
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  duration?: number;
  thumbnailUrl?: string;
  videoVariants?: MediaVideoVariants;
  compressionSummary?: string;
}

export async function optimizeImageFileForUpload(file: File, maxDim = 2000): Promise<File> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    return file;
  }
  if (file.type === 'image/svg+xml' || (file.size <= 450 * 1024 && /\.(jpe?g|png|webp)$/i.test(file.name))) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const keepPng = file.type === 'image/png' && file.size < 1.5 * 1024 * 1024;
    const outputType = keepPng ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputType, keepPng ? undefined : 0.86)
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }
    const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${base}.${keepPng ? 'png' : 'jpg'}`, { type: outputType });
  } catch {
    return file;
  }
}

function uploadViaXhr(
  uploadUrl: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && json.secure_url) {
          onProgress?.(100);
          resolve(json);
        } else {
          const msg = json?.error?.message || `Cloudinary upload failed (HTTP ${xhr.status}).`;
          reject(new Error(msg));
        }
      } catch {
        reject(new Error(`Cloudinary returned unexpected status ${xhr.status}.`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading directly to Cloudinary.'));
    xhr.send(formData);
  });
}

export async function uploadMediaDirectToCloudinary(
  rawFile: File,
  bucket: 'logos' | 'event-posters' | 'media-gallery' | 'receipts' | 'avatars',
  onProgress?: (percent: number) => void
): Promise<UploadedMediaResult | { ok: false; error: string }> {
  const isVideo =
    bucket === 'media-gallery' &&
    (rawFile.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(rawFile.name));

  // Direct-to-Cloudinary upload for photos and videos (bypasses Vercel body limits cleanly!)
  if (bucket !== 'receipts') {
    try {
      const preparedFile = isVideo ? rawFile : await optimizeImageFileForUpload(rawFile);
      const signRes = await fetch('/api/admin/upload/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bucket,
          fileName: preparedFile.name,
          mimeType: preparedFile.type,
          fileSize: preparedFile.size,
        }),
      });

      const signData = await signRes.json().catch(() => ({}));
      if (!signRes.ok) {
        return { ok: false, error: signData.error || `Upload authorization failed (HTTP ${signRes.status}).` };
      }

      const fd = new FormData();
      fd.append('file', preparedFile);
      fd.append('folder', String(signData.folder));
      if (signData.transformation) fd.append('transformation', String(signData.transformation));
      if (signData.eager) fd.append('eager', String(signData.eager));
      if (signData.eagerAsync) fd.append('eager_async', String(signData.eagerAsync));

      if (signData.apiKey && signData.signature && signData.timestamp) {
        fd.append('api_key', String(signData.apiKey));
        fd.append('timestamp', String(signData.timestamp));
        fd.append('signature', String(signData.signature));
      } else if (signData.uploadPreset) {
        fd.append('upload_preset', String(signData.uploadPreset));
      }

      const uploaded = await uploadViaXhr(String(signData.uploadUrl), fd, onProgress);
      const secureUrl = String(uploaded.secure_url);
      const publicId = String(uploaded.public_id || '');
      const width = typeof uploaded.width === 'number' ? uploaded.width : undefined;
      const height = typeof uploaded.height === 'number' ? uploaded.height : undefined;
      const bytes = typeof uploaded.bytes === 'number' ? uploaded.bytes : preparedFile.size;
      const format = typeof uploaded.format === 'string' ? uploaded.format : undefined;
      const duration = typeof uploaded.duration === 'number' ? uploaded.duration : undefined;

      return {
        ok: true,
        url: secureUrl,
        publicId,
        resourceType: isVideo ? 'video' : 'image',
        width,
        height,
        bytes,
        format,
        duration,
        compressionSummary: isVideo
          ? 'H.264/AAC MP4 compressed + adaptive multi-resolution variants'
          : 'Cloudinary auto-compressed (q_auto, max 2000px limit)',
      };
    } catch (err) {
      // For videos, do not silently try Vercel serverless route due to payload limits
      if (isVideo) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Direct Cloudinary video upload failed.',
        };
      }
      // For small images, fall back cleanly to /api/admin/upload
    }
  }

  try {
    const file = bucket === 'receipts' ? rawFile : await optimizeImageFileForUpload(rawFile);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('bucket', bucket);

    const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: `Upload error (HTTP ${res.status}). Check file size (< 6 MB for photos) and Cloudinary settings.`,
      };
    }

    if (!res.ok || !data.url) {
      return {
        ok: false,
        error: String(data.error || `Upload failed (HTTP ${res.status}).`),
      };
    }

    onProgress?.(100);
    return {
      ok: true,
      url: String(data.url),
      publicId: data.public_id ? String(data.public_id) : undefined,
      resourceType: (data.resource_type as 'image' | 'video' | 'raw') || 'image',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during upload.',
    };
  }
}

export async function uploadFileToMediaStorage(
  rawFile: File,
  bucket: 'logos' | 'event-posters' | 'media-gallery' | 'receipts' | 'avatars'
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const res = await uploadMediaDirectToCloudinary(rawFile, bucket);
  if (!res.ok) return res;
  return { ok: true, url: res.url };
}
