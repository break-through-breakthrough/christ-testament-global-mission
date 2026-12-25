import crypto from 'crypto';

export interface CloudinaryCredentials {
  cloudName: string;
  apiKey?: string;
  apiSecret?: string;
  uploadPreset?: string;
}

// Incoming upload compression & dimension limit for all uploaded images:
// quality: "auto", width: 2000, height: 2000, crop: "limit" (retains aspect ratio, never upscales smaller images).
export const CLOUDINARY_IMAGE_INCOMING_TRANSFORMATION = 'c_limit,h_2000,q_auto,w_2000';

// Background eager video transcoding presets for H.264 MP4 + JPG thumbnail generation without upscaling
export const CLOUDINARY_VIDEO_EAGER_TRANSFORMATIONS = [
  'c_limit,h_1080,q_auto:good,vc_h264,f_mp4',
  'c_limit,h_720,q_auto:good,vc_h264,f_mp4',
  'c_limit,h_480,q_auto:good,vc_h264,f_mp4',
  'c_limit,h_360,q_auto:eco,vc_h264,f_mp4',
  'c_fill,w_960,h_540,q_auto,f_jpg',
].join('|');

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

export function signCloudinaryParams(
  signParams: Record<string, string>,
  apiSecret: string
): string {
  const toSign =
    Object.keys(signParams)
      .filter((k) => signParams[k] !== undefined && signParams[k] !== '')
      .sort()
      .map((k) => `${k}=${signParams[k]}`)
      .join('&') + apiSecret;
  return crypto.createHash('sha1').update(toSign).digest('hex');
}

export function createDirectCloudinaryUploadSignature(params: {
  folder: string;
  resourceType: 'image' | 'video' | 'raw';
}): {
  cloudName: string;
  uploadUrl: string;
  folder: string;
  timestamp?: string;
  apiKey?: string;
  signature?: string;
  uploadPreset?: string;
  transformation?: string;
  eager?: string;
  eagerAsync?: string;
} {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error(
      'Cloudinary is not configured. Add CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET).'
    );
  }

  const folderPath = `ctgm/${params.folder}`;
  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${params.resourceType}/upload`;

  if (creds.apiKey && creds.apiSecret) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signParams: Record<string, string> = {
      folder: folderPath,
      timestamp,
    };

    if (params.resourceType === 'image') {
      signParams.transformation = CLOUDINARY_IMAGE_INCOMING_TRANSFORMATION;
    } else if (params.resourceType === 'video') {
      signParams.eager = CLOUDINARY_VIDEO_EAGER_TRANSFORMATIONS;
      signParams.eager_async = 'true';
    }

    const signature = signCloudinaryParams(signParams, creds.apiSecret);
    return {
      cloudName: creds.cloudName,
      uploadUrl,
      folder: folderPath,
      timestamp,
      apiKey: creds.apiKey,
      signature,
      transformation: signParams.transformation,
      eager: signParams.eager,
      eagerAsync: signParams.eager_async,
    };
  }

  return {
    cloudName: creds.cloudName,
    uploadUrl,
    folder: folderPath,
    uploadPreset: creds.uploadPreset,
  };
}

export async function uploadBufferToCloudinary(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folder: string;
}): Promise<{
  secureUrl: string;
  publicId: string;
  resourceType: 'image' | 'video' | 'raw';
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  duration?: number;
}> {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    throw new Error(
      'Cloudinary is not configured. Add CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET) in .env.local or Vercel Environment Variables.'
    );
  }

  const isRawDoc =
    params.mimeType === 'application/pdf' ||
    /\.(pdf|docx?|xlsx?|pptx?|csv|txt)$/i.test(params.fileName);
  const isVideo =
    params.mimeType.startsWith('video/') || /\.(mp4|mov|webm|m4v|avi)$/i.test(params.fileName);
  const resourceType: 'image' | 'video' | 'raw' = isRawDoc ? 'raw' : isVideo ? 'video' : 'image';

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${resourceType}/upload`;
  const folderPath = `ctgm/${params.folder}`;

  const fd = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: params.mimeType || 'application/octet-stream',
  });
  fd.append('file', blob, params.fileName);
  fd.append('folder', folderPath);

  const isSigned = Boolean(creds.apiKey && creds.apiSecret);
  const transformation =
    isSigned && resourceType === 'image' ? CLOUDINARY_IMAGE_INCOMING_TRANSFORMATION : undefined;
  const eager =
    isSigned && resourceType === 'video' ? CLOUDINARY_VIDEO_EAGER_TRANSFORMATIONS : undefined;
  if (transformation) {
    fd.append('transformation', transformation);
  }
  if (eager) {
    fd.append('eager', eager);
    fd.append('eager_async', 'true');
  }

  if (isSigned && creds.apiKey && creds.apiSecret) {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signParams: Record<string, string> = {
      folder: folderPath,
      timestamp,
    };
    if (transformation) {
      signParams.transformation = transformation;
    }
    if (eager) {
      signParams.eager = eager;
      signParams.eager_async = 'true';
    }
    const signature = signCloudinaryParams(signParams, creds.apiSecret);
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
    width: typeof json.width === 'number' ? json.width : undefined,
    height: typeof json.height === 'number' ? json.height : undefined,
    bytes: typeof json.bytes === 'number' ? json.bytes : undefined,
    format: typeof json.format === 'string' ? json.format : undefined,
    duration: typeof json.duration === 'number' ? json.duration : undefined,
  };
}
