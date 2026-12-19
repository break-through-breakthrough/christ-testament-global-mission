export const CTGM_DEFAULT_BASE_URL = 'https://christ-testament-global-mission-4li.vercel.app';

export function getSiteBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    CTGM_DEFAULT_BASE_URL;
  return raw.replace(/\/+$/, '');
}

export function buildMediaShareUrl(
  kind: 'video' | 'album',
  id: string,
  originOverride?: string | null
): string {
  const base = (originOverride || getSiteBaseUrl()).replace(/\/+$/, '');
  return kind === 'video' ? `${base}/media/video/${id}` : `${base}/media/album/${id}`;
}
