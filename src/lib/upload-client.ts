'use client';

export async function optimizeImageFileForUpload(file: File, maxDim = 2000): Promise<File> {
  if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    return file;
  }
  // Skip SVG or files already <= 450 KB that do not exceed maxDim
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

export async function uploadFileToMediaStorage(
  rawFile: File,
  bucket: 'logos' | 'event-posters' | 'media-gallery' | 'receipts' | 'avatars'
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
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
        error: `Upload error (HTTP ${res.status}). Check file size (< 6 MB) and Cloudinary settings.`,
      };
    }

    if (!res.ok || !data.url) {
      return {
        ok: false,
        error: String(data.error || `Upload failed (HTTP ${res.status}).`),
      };
    }

    return { ok: true, url: String(data.url) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during upload.',
    };
  }
}
