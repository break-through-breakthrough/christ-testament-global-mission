export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MIN_SLUG_LENGTH = 3;
export const MAX_SLUG_LENGTH = 80;

export function slugifyTitle(input: string): string {
  return String(input || '')
    .toLowerCase()
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH);
}

export function validateCustomSlug(raw: string): {
  ok: boolean;
  slug: string;
  error?: string;
} {
  const cleaned = slugifyTitle(raw);
  if (!cleaned) {
    return { ok: false, slug: '', error: 'Slug cannot be empty.' };
  }
  if (cleaned.length < MIN_SLUG_LENGTH) {
    return {
      ok: false,
      slug: cleaned,
      error: `Custom link slug must be at least ${MIN_SLUG_LENGTH} characters long.`,
    };
  }
  if (cleaned.length > MAX_SLUG_LENGTH) {
    return {
      ok: false,
      slug: cleaned.slice(0, MAX_SLUG_LENGTH),
      error: `Custom link slug cannot exceed ${MAX_SLUG_LENGTH} characters.`,
    };
  }
  if (!SLUG_REGEX.test(cleaned)) {
    return {
      ok: false,
      slug: cleaned,
      error: 'Use lowercase letters, numbers, and hyphens only (no spaces or special symbols).',
    };
  }
  const reserved = new Set(['new', 'edit', 'admin', 'studio', 'api', 'upload', 'download']);
  if (reserved.has(cleaned)) {
    return {
      ok: false,
      slug: cleaned,
      error: `"${cleaned}" is a reserved URL name. Choose another slug.`,
    };
  }
  return { ok: true, slug: cleaned };
}

export function isUuidLike(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    String(value || '').trim()
  );
}
