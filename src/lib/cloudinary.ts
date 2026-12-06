import crypto from 'crypto';

interface CloudinaryCredentials {
  cloudName: string;
  apiKey?: string;
  apiSecret?: string;
  uploadPreset?: string;
}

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
}): Promise<{ secureUrl: string; publicId: string }> {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error(
      'Cloudinary is not configured. Add CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET) in .env.local or Vercel Environment Variables.'
    );
  }

  const isPdf = params.mimeType === 'application/pdf' || /\.pdf$/i.test(params.fileName);
  const resourceType = isPdf ? 'raw' : 'image';
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${resourceType}/upload`;

  const fd = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: params.mimeType || 'application/octet-stream',
  });
  fd.append('file', blob, params.fileName);
  fd.append('folder', `ctgm/${params.folder}`);

  if (creds.apiKey && creds.apiSecret) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const toSign = `folder=ctgm/${params.folder}&timestamp=${timestamp}${creds.apiSecret}`;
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
  };
}
