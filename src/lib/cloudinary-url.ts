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

  // Skip if already optimized with f_auto & q_auto
  if (/^(?:[^/]*,)?(?:f_auto|q_auto)/.test(rest)) {
    return trimmed;
  }

  const transforms = ['f_auto', 'q_auto'];
  if (options?.width && options.width > 0) {
    transforms.push(`w_${Math.round(options.width)}`, 'c_limit');
  }

  return `${prefix}${transforms.join(',')}/${rest}`;
}
