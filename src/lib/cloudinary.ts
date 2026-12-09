import crypto from 'crypto';

interface CloudinaryCredentials {
  cloudName: string;
  apiKey?: string;
  apiSecret?: string;
  uploadPreset?: string;
}

// Incoming upload compression & dimension limit for all uploaded images:
// quality: "auto", width: 2000, height: 2000, crop: "limit" (retains aspect ratio, never upscales smaller images).
export const CLOUDINARY_IMAGE_INCOMING_TRANSFORMATION = 'c_limit,h_2000,q_auto,w_2000';

export function getCloudinaryCredentials(): CloudinaryCredentials | null {
  const url = process.env.CLOUDINARY_URL?.trim();
  if (url && url.startsWith('cloudinary://')) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname && parsed.username && parsed.password) {
        return {
          cloudName: parsed.hostname,
          apiKey: decodeURIComponent(parsed.username),
          apiSecret: decodeURIComponent(parsed.password),
        };
      }
    } catch {
      // fall through
    }
  }

  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME?.trim() ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim() ||
    '';
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || '';
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || '';
  const uploadPreset =
    process.env.CLOUDINARY_UPLOAD_PRESET?.trim() ||
    process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET?.trim() ||
    '';

  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  if (cloudName && uploadPreset) {
    return { cloudName, uploadPreset };
  }

  return null;
}

export function isCloudinaryConfigured(): boolean {
  return getCloudinaryCredentials() !== null;
}

export async function uploadBufferToCloudinary(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folder: string;
}): Promise<{ secureUrl: string; publicId: string; resourceType: 'image' | 'video' | 'raw' }> {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error(
      'Cloudinary is not configured. Add CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET) in .env.local or Vercel Environment Variables.'
    );
  }

  const isPdf = params.mimeType === 'application/pdf' || /\.pdf$/i.test(params.fileName);
  const isVideo =
    params.mimeType.startsWith('video/') || /\.(mp4|mov|webm|m4v|avi)$/i.test(params.fileName);
  const resourceType: 'image' | 'video' | 'raw' = isPdf ? 'raw' : isVideo ? 'video' : 'image';

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${resourceType}/upload`;
  const folderPath = `ctgm/${params.folder}`;

  const fd = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: params.mimeType || 'application/octet-stream',
  });
  fd.append('file', blob, params.fileName);
  fd.append('folder', folderPath);

  // Only compress image uploads; NEVER apply image compression transformations to videos or raw PDFs
  const transformation = resourceType === 'image' ? CLOUDINARY_IMAGE_INCOMING_TRANSFORMATION : undefined;
  if (transformation) {
    fd.append('transformation', transformation);
  }

  if (creds.apiKey && creds.apiSecret) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signParams: Record<string, string> = {
      folder: folderPath,
      timestamp,
    };
    if (transformation) {
      signParams.transformation = transformation;
    }
    const toSign =
      Object.keys(signParams)
        .sort()
        .map((k) => `${k}=${signParams[k]}`)
        .join('&') + creds.apiSecret;
    const signature = crypto.createHash('sha1').update(toSign).digest('hex');
    fd.append('timestamp', timestamp);
    fd.append('api_key', creds.apiKey);
    fd.append('signature', signature);
  } else if (creds.uploadPreset) {
    fd.append('upload_preset', creds.uploadPreset);
  }

  const res = await fetch(endpoint, { method: 'POST', body: fd });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Cloudinary returned unexpected status ${res.status}.`);
  }

  if (!res.ok || !json.secure_url) {
    const errObj = json.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `Cloudinary upload failed (HTTP ${res.status}).`);
  }

  return {
    secureUrl: String(json.secure_url),
    publicId: String(json.public_id || ''),
    resourceType,
  };
}
