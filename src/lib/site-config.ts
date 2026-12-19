export const CTGM_DEFAULT_BASE_URL = 'https://christ-testament-global-mission-4li.vercel.app';

export type ShareEntityKind = 'video' | 'photo' | 'album' | 'sermon';

export function getSiteBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    CTGM_DEFAULT_BASE_URL;
  return raw.replace(/\/+$/, '');
}

export function buildMediaSharePath(kind: ShareEntityKind, slugOrId: string): string {
  const clean = encodeURIComponent(String(slugOrId || '').trim());
  if (kind === 'video') return `/media/video/${clean}`;
  if (kind === 'photo') return `/media/photo/${clean}`;
  if (kind === 'album') return `/media/album/${clean}`;
  return `/sermons/${clean}`;
}

export function buildMediaShareUrl(
  kind: ShareEntityKind,
  slugOrId: string,
  originOverride?: string | null
): string {
  const base = (originOverride || getSiteBaseUrl()).replace(/\/+$/, '');
  return `${base}${buildMediaSharePath(kind, slugOrId)}`;
}

export function toAbsoluteHttpsUrl(maybeUrl?: string | null, originOverride?: string | null): string {
  const base = (originOverride || getSiteBaseUrl()).replace(/\/+$/, '');
  const trimmed = String(maybeUrl || '').trim();
  if (!trimmed) return `${base}/icon-512.png`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${base}${trimmed}`;
  return `${base}/${trimmed}`;
}
