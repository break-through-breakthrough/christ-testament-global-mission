import type { MediaVideoVariants } from './types';

const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|avi)(\?.*)?$/i;

export function sanitizeDownloadFilename(rawTitle: string | null | undefined, fallback = 'CTGM_Media'): string {
  const cleaned = String(rawTitle || fallback)
    .normalize('NFKD')
    .replace(/[^\w\s-]+/g, '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .slice(0, 70);
  return cleaned || fallback;
}

/**
 * Client & Server safe Cloudinary image delivery URL optimizer.
 * Applies q_auto and f_auto (and optional responsive width limit) cleanly to
 * Cloudinary /image/upload/ URLs while leaving videos, raw PDFs, and external URLs untouched.
 */
export function optimizeCloudinaryUrl(
  url: string | null | undefined,
  options?: { width?: number }
): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes('/image/upload/')) {
    return trimmed;
  }

  const marker = '/image/upload/';
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return trimmed;

  const prefix = trimmed.slice(0, idx + marker.length);
  const rest = trimmed.slice(idx + marker.length);

  if (/^(?:[^/]*,)?(?:f_auto|q_auto)/.test(rest)) {
    return trimmed;
  }

  const transforms = ['f_auto', 'q_auto'];
  if (options?.width && options.width > 0) {
    transforms.push(`w_${Math.round(options.width)}`, 'c_limit');
  }

  return `${prefix}${transforms.join(',')}/${rest}`;
}

/**
 * Generates an automatic JPG video poster thumbnail from any Cloudinary /video/upload/ URL.
 */
export function getCloudinaryVideoThumbnailUrl(url: string | null | undefined, width = 960): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes('/video/upload/')) {
    return '';
  }

  const marker = '/video/upload/';
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return '';

  const prefix = trimmed.slice(0, idx + marker.length);
  const rest = trimmed.slice(idx + marker.length).replace(VIDEO_EXT_RE, '.jpg');
  const cleanRest = rest.replace(/^[^/]*f_jpg[^/]*\//, '');
  const h = Math.round((width * 9) / 16);
  return `${prefix}c_fill,w_${Math.round(width)},h_${h},so_auto,q_auto,f_jpg/${cleanRest}`;
}

/**
 * Builds an optimized H.264/AAC MP4 delivery URL capped at `maxHeight` without upscaling.
 */
export function getCloudinaryVideoVariantUrl(
  url: string | null | undefined,
  maxHeight: 360 | 480 | 720 | 1080 = 720
): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes('/video/upload/')) {
    return trimmed;
  }

  const marker = '/video/upload/';
  const idx = trimmed.indexOf(marker);
  if (idx === -1) return trimmed;

  const prefix = trimmed.slice(0, idx + marker.length);
  const rest = trimmed.slice(idx + marker.length).replace(VIDEO_EXT_RE, '.mp4');
  const q = maxHeight <= 480 ? 'q_auto:eco' : 'q_auto:good';
  return `${prefix}c_limit,h_${maxHeight},${q},vc_h264,ac_aac,f_mp4/${rest}`;
}

/**
 * Generates non-upscaled adaptive video playback URLs based on the uploaded video's height.
 */
export function buildVideoVariantsForMetadata(
  secureUrl: string,
  originalHeight?: number | null
): MediaVideoVariants {
  if (!secureUrl.includes('res.cloudinary.com') || !secureUrl.includes('/video/upload/')) {
    return { compressed: secureUrl };
  }
  const h = originalHeight && originalHeight > 0 ? originalHeight : 1080;
  const variants: MediaVideoVariants = {
    '360p': getCloudinaryVideoVariantUrl(secureUrl, 360),
  };
  if (h >= 440) variants['480p'] = getCloudinaryVideoVariantUrl(secureUrl, 480);
  if (h >= 680) variants['720p'] = getCloudinaryVideoVariantUrl(secureUrl, 720);
  if (h >= 1000) variants['1080p'] = getCloudinaryVideoVariantUrl(secureUrl, 1080);

  variants.compressed =
    variants['720p'] || variants['480p'] || variants['360p'] || variants['1080p'] || secureUrl;

  return variants;
}

/**
 * Produces a Cloudinary attachment-download URL (fl_attachment:<filename>) for the
 * compressed/optimized photo or video so mobile & desktop browsers always download instead of previewing.
 */
export function getCloudinaryDownloadUrl(params: {
  url: string;
  title: string;
  mediaType: 'image' | 'video';
  quality?: '360p' | '480p' | '720p' | '1080p' | 'compressed';
  originalHeight?: number | null;
}): string {
  const { url, title, mediaType, quality = 'compressed', originalHeight } = params;
  const trimmed = (url || '').trim();
  if (!trimmed.includes('res.cloudinary.com')) return trimmed;

  const slug = sanitizeDownloadFilename(title, mediaType === 'video' ? 'CTGM_Video' : 'CTGM_Photo');

  if (mediaType === 'image' && trimmed.includes('/image/upload/')) {
    const marker = '/image/upload/';
    const idx = trimmed.indexOf(marker);
    const prefix = trimmed.slice(0, idx + marker.length);
    let rest = trimmed.slice(idx + marker.length);
    // Strip any delivery transform prefix so we apply consistent high-quality compressed download
    rest = rest.replace(/^(?:[^/]*,(?:f_auto|q_auto)[^/]*\/)/, '');
    const dlUrl = `${prefix}fl_attachment:${slug},c_limit,w_2000,h_2000,q_auto:good,f_jpg/${rest}`;
    return dlUrl.replace(/\.(webp|png|jpe?g)(\?.*)?$/i, '.jpg');
  }

  if (mediaType === 'video' && trimmed.includes('/video/upload/')) {
    const marker = '/video/upload/';
    const idx = trimmed.indexOf(marker);
    const prefix = trimmed.slice(0, idx + marker.length);
    const rest = trimmed.slice(idx + marker.length).replace(VIDEO_EXT_RE, '.mp4');

    const origH = originalHeight && originalHeight > 0 ? originalHeight : 1080;
    let targetH: 360 | 480 | 720 | 1080 = 720;
    if (quality === '360p') targetH = 360;
    else if (quality === '480p') targetH = origH >= 440 ? 480 : 360;
    else if (quality === '1080p') targetH = origH >= 1000 ? 1080 : origH >= 680 ? 720 : 480;
    else {
      // '720p' or 'compressed' — cap cleanly at 720p (or 480p/360p if smaller source) for fast downloads
      targetH = origH >= 680 ? 720 : origH >= 440 ? 480 : 360;
    }

    const q = targetH <= 480 ? 'q_auto:eco' : 'q_auto:good';
    return `${prefix}fl_attachment:${slug},c_limit,h_${targetH},${q},vc_h264,ac_aac,f_mp4/${rest}`;
  }

  return trimmed;
}
