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

function sendXhrRequest(params: {
  uploadUrl: string;
  formData: FormData;
  headers?: Record<string, string>;
  onProgress?: (percent: number) => void;
}): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', params.uploadUrl, true);
    if (params.headers) {
      for (const [k, v] of Object.entries(params.headers)) {
        xhr.setRequestHeader(k, v);
      }
    }
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && params.onProgress) {
        params.onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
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
    xhr.send(params.formData);
  });
}

function buildSignedFormData(
  fileOrChunk: Blob,
  fileName: string,
  signData: Record<string, unknown>
): FormData {
  const fd = new FormData();
  fd.append('file', fileOrChunk, fileName);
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
  return fd;
}

async function uploadFileInChunksToCloudinary(
  file: File,
  signData: Record<string, unknown>,
  onProgress?: (percent: number) => void
): Promise<Record<string, unknown>> {
  const chunkSize = 15 * 1024 * 1024; // 15 MB per chunk for reliable mobile & desktop uploads
  if (file.size <= 20 * 1024 * 1024) {
    const fd = buildSignedFormData(file, file.name, signData);
    const json = await sendXhrRequest({
      uploadUrl: String(signData.uploadUrl),
      formData: fd,
      onProgress,
    });
    if (!json.secure_url) {
      throw new Error('Cloudinary did not return a secure media URL.');
    }
    onProgress?.(100);
    return json;
  }

  const uploadId = `ctgm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  let start = 0;
  let finalResponse: Record<string, unknown> = {};

  while (start < file.size) {
    const end = Math.min(start + chunkSize, file.size);
    const chunkBlob = file.slice(start, end);
    const fd = buildSignedFormData(chunkBlob, file.name, signData);

    finalResponse = await sendXhrRequest({
      uploadUrl: String(signData.uploadUrl),
      formData: fd,
      headers: {
        'X-Unique-Upload-Id': uploadId,
        'Content-Range': `bytes ${start}-${end - 1}/${file.size}`,
      },
      onProgress: (chunkPct) => {
        const overall = Math.round(((start + ((end - start) * chunkPct) / 100) / file.size) * 99);
        onProgress?.(Math.min(99, overall));
      },
    });

    start = end;
  }

  if (!finalResponse.secure_url) {
    throw new Error('Chunked Cloudinary upload finished without returning secure_url.');
  }
  onProgress?.(100);
  return finalResponse;
}

export async function uploadMediaDirectToCloudinary(
  rawFile: File,
  bucket: 'logos' | 'event-posters' | 'media-gallery' | 'receipts' | 'avatars' | 'documents' | 'daily-posts',
  onProgress?: (percent: number) => void
): Promise<UploadedMediaResult | { ok: false; error: string }> {
  const isVideo =
    (bucket === 'media-gallery' || bucket === 'daily-posts') &&
    (rawFile.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|3gp)$/i.test(rawFile.name));
  const isDoc =
    bucket === 'documents' &&
    (/\.(pdf|docx?|xlsx?|pptx?|csv|txt)$/i.test(rawFile.name) ||
      rawFile.type === 'application/pdf' ||
      rawFile.type.includes('word') ||
      rawFile.type.includes('excel') ||
      rawFile.type.includes('spreadsheet') ||
      rawFile.type.includes('powerpoint') ||
      rawFile.type.includes('presentation'));

  // Direct-to-Cloudinary upload for photos, videos, and documents (bypasses Vercel body limits cleanly!)
  if (bucket !== 'receipts') {
    try {
      const preparedFile = isVideo || isDoc ? rawFile : await optimizeImageFileForUpload(rawFile);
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

      const uploaded = await uploadFileInChunksToCloudinary(preparedFile, signData, onProgress);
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
          ? 'H.264 MP4 compressed + adaptive multi-resolution variants'
          : 'Cloudinary auto-compressed (q_auto, max 2000px limit)',
      };
    } catch (err) {
      if (isVideo) {
        const msg = err instanceof Error ? err.message : 'Direct Cloudinary video upload failed.';
        if (msg.toLowerCase().includes('file size too large') || msg.toLowerCase().includes('maximum')) {
          return {
            ok: false,
            error: `${msg} (Note: Cloudinary Free plans cap single videos at 100 MB; trim/compress under 100 MB or use an External Video Link.)`,
          };
        }
        return { ok: false, error: msg };
      }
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
  bucket: 'logos' | 'event-posters' | 'media-gallery' | 'receipts' | 'avatars' | 'documents' | 'daily-posts'
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const res = await uploadMediaDirectToCloudinary(rawFile, bucket);
  if (!res.ok) return res;
  return { ok: true, url: res.url };
}
