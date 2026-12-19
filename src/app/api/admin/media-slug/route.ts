import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { requirePermission, writeAuditLog } from '@/lib/auth-server';
import { buildMediaShareUrl, type ShareEntityKind } from '@/lib/site-config';
import { validateCustomSlug } from '@/lib/slugs';

const ENTITY_CONFIG: Record<
  ShareEntityKind,
  { table: 'media_gallery' | 'media_albums' | 'sermons'; permission: string }
> = {
  video: { table: 'media_gallery', permission: 'media.manage' },
  photo: { table: 'media_gallery', permission: 'media.manage' },
  album: { table: 'media_albums', permission: 'media.manage' },
  sermon: { table: 'sermons', permission: 'sermons.manage' },
};

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const entityType = String(body.entityType || '') as ShareEntityKind;
    const entityId = String(body.entityId || '').trim();
    const rawSlug = String(body.slug || '').trim();

    const cfg = ENTITY_CONFIG[entityType];
    if (!cfg || !entityId) {
      return NextResponse.json({ error: 'Valid entityType and entityId are required.' }, { status: 400 });
    }

    const auth = await requirePermission(cfg.permission);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const current = await dbQueryOne<{ id: string; custom_slug: string | null }>(
      `select id, custom_slug from public.${cfg.table} where id = $1 limit 1`,
      [entityId]
    );
    if (!current) {
      return NextResponse.json({ error: 'Record not found.' }, { status: 404 });
    }

    let nextSlug: string | null = null;
    if (rawSlug) {
      const check = validateCustomSlug(rawSlug);
      if (!check.ok) {
        return NextResponse.json({ error: check.error || 'Invalid custom share link slug.' }, { status: 400 });
      }
      nextSlug = check.slug;

      const conflict = await dbQueryOne<{ id: string }>(
        `select id from public.${cfg.table}
         where lower(custom_slug) = lower($1) and id <> $2
         limit 1`,
        [nextSlug, entityId]
      );
      if (conflict) {
        return NextResponse.json(
          { error: `The custom link "${nextSlug}" is already in use. Please choose a unique link name.` },
          { status: 409 }
        );
      }
    }

    const oldSlug = current.custom_slug?.trim() || null;
    if (oldSlug && oldSlug.toLowerCase() !== (nextSlug || '').toLowerCase()) {
      await dbQuery(
        `insert into public.media_slug_history (entity_type, entity_id, old_slug)
         values ($1, $2, $3)`,
        [entityType, entityId, oldSlug]
      );
    }

    await dbQuery(
      `update public.${cfg.table} set custom_slug = $1 where id = $2`,
      [nextSlug, entityId]
    );

    const shareUrl = buildMediaShareUrl(entityType, nextSlug || entityId);
    await writeAuditLog({
      actor: auth.profile,
      action: 'CUSTOM_SHARE_LINK_UPDATED',
      targetTable: cfg.table,
      targetId: entityId,
      details: { entityType, oldSlug, newSlug: nextSlug, shareUrl },
    });

    return NextResponse.json({
      ok: true,
      entityId,
      customSlug: nextSlug,
      shareUrl,
      previousSlugRedirected: Boolean(oldSlug && oldSlug !== nextSlug),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to update custom share link.' },
      { status: 500 }
    );
  }
}
