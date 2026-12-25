import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import {
  buildVideoVariantsForMetadata,
  getCloudinaryVideoThumbnailUrl,
} from '@/lib/cloudinary-url';
import { canRectifyExisting } from '@/lib/permissions';
import { sendMinistryNotification } from '@/lib/push';

const RESOURCE_PERMISSIONS: Record<string, string> = {
  organization_settings: 'org.manage',
  scriptures: 'scriptures.manage',
  events: 'events.manage',
  leaders: 'leaders.manage',
  departments: 'departments.manage',
  praise_worship_members: 'praise_worship.manage',
  praise_worship_songs: 'praise_worship.manage',
  projects: 'projects.manage',
  sermons: 'sermons.manage',
  media_albums: 'media.manage',
  media_gallery: 'media.manage',
  updates: 'updates.manage',
  ministry_impact: 'impact.manage',
  prayer_requests: 'prayers.view',
  comments: 'comments.moderate',
};

const TABLE_COLUMNS: Record<string, Set<string>> = {
  organization_settings: new Set([
    'name',
    'short_name',
    'motto',
    'vision',
    'mission',
    'core_values',
    'ministry_history',
    'about_text',
    'statement_of_faith',
    'objectives',
    'logo_url',
    'logo_width_px',
    'official_email',
    'official_contact_phone',
    'physical_location',
    'service_times',
    'social_links',
    'mpesa_config',
    'theme_config',
    'section_visibility',
    'app_config',
    'updated_at',
  ]),
  scriptures: new Set([
    'bible_book',
    'chapter_verse',
    'scripture_text',
    'translation',
    'copyright_notice',
    'scripture_date',
    'reflection',
    'prayer_title',
    'prayer_points',
    'prayer_text',
    'contributor_name',
    'visibility',
    'is_scheduled',
    'created_by',
  ]),
  events: new Set([
    'title',
    'description',
    'theme',
    'event_date',
    'end_date',
    'start_time',
    'end_time',
    'venue',
    'main_speaker',
    'participating_ministers',
    'poster_url',
    'poster_position',
    'additional_photos',
    'video_links',
    'status',
    'visibility',
    'created_by',
  ]),
  leaders: new Set([
    'full_name',
    'official_position',
    'hierarchy_rank',
    'department',
    'photo_url',
    'biography',
    'responsibilities',
    'ministry_experience',
    'approved_public_contact',
    'is_active',
  ]),
  departments: new Set(['name', 'leader_name', 'description', 'rehearsal_schedule', 'worship_schedule']),
  praise_worship_members: new Set(['full_name', 'role_instrument', 'voice_section', 'is_active']),
  praise_worship_songs: new Set(['title', 'musical_key', 'tempo', 'lead_minister', 'scheduled_date', 'notes']),
  projects: new Set([
    'name',
    'description',
    'location',
    'objectives',
    'project_leader',
    'budget_kes',
    'start_date',
    'expected_completion_date',
    'photos',
    'videos',
    'progress_reports',
    'status',
    'visibility',
  ]),
  sermons: new Set([
    'title',
    'preacher',
    'sermon_date',
    'bible_reference',
    'description',
    'youtube_url',
    'facebook_url',
    'audio_url',
    'sermon_notes',
    'category',
    'custom_slug',
    'visibility',
    'created_by',
  ]),
  media_albums: new Set([
    'title',
    'description',
    'event_name',
    'album_date',
    'category',
    'cover_url',
    'custom_slug',
    'is_published',
    'visibility',
    'allow_share',
    'allow_download',
    'created_by',
    'updated_at',
  ]),
  media_gallery: new Set([
    'album_id',
    'title',
    'category',
    'custom_slug',
    'media_type',
    'media_url',
    'thumbnail_url',
    'cloudinary_public_id',
    'platform',
    'caption',
    'media_date',
    'is_published',
    'allow_share',
    'allow_download',
    'visibility',
    'processing_status',
    'compression_summary',
    'duration_seconds',
    'width',
    'height',
    'file_bytes',
    'format',
    'video_variants',
    'created_by',
  ]),
  updates: new Set([
    'title',
    'category',
    'body',
    'status',
    'publish_at',
    'author_name',
    'media_mode',
    'photos',
    'video_url',
    'thumbnail_url',
    'bible_reference',
    'allow_comments',
    'custom_slug',
    'created_by',
  ]),
  ministry_impact: new Set([
    'event_id',
    'record_type',
    'title',
    'description',
    'category',
    'photos',
    'record_date',
    'location',
    'count',
    'minister_responsible',
    'follow_up_progress',
    'private_notes',
    'approved_for_aggregate',
    'visibility',
    'created_by',
  ]),
  prayer_requests: new Set(['submitter_name', 'category', 'request_text', 'request_date', 'is_public_approved', 'status']),
  comments: new Set(['status']),
};

const JSONB_COLUMNS = new Set([
  'core_values',
  'objectives',
  'service_times',
  'social_links',
  'mpesa_config',
  'theme_config',
  'section_visibility',
  'app_config',
  'prayer_points',
  'participating_ministers',
  'additional_photos',
  'video_links',
  'photos',
  'videos',
  'progress_reports',
  'video_variants',
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(val: unknown): boolean {
  return UUID_RE.test(String(val || ''));
}

function normalizeValue(key: string, val: unknown): { value: unknown; cast: string } {
  if (JSONB_COLUMNS.has(key)) {
    return { value: JSON.stringify(val ?? []), cast: '::jsonb' };
  }
  if (val === '') {
    return { value: null, cast: '' };
  }
  return { value: val, cast: '' };
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Neon database is not configured in Environment Variables (DATABASE_URL).' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const table = String(body.table || '');
    const payload = (body.payload || {}) as Record<string, unknown>;

    const perm = RESOURCE_PERMISSIONS[table];
    const allowedCols = TABLE_COLUMNS[table];
    if (!perm || !allowedCols || table === 'organization_settings') {
      return NextResponse.json({ error: 'Unsupported resource.' }, { status: 400 });
    }

    const auth = await requirePermission(perm);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const actorUuid = getActorUuid(auth.profile);
    const dataObj: Record<string, unknown> = { ...payload };
    if (allowedCols.has('created_by') && dataObj.created_by === undefined) {
      dataObj.created_by = actorUuid;
    }
    if (table === 'ministry_impact' && dataObj.visibility !== undefined && dataObj.approved_for_aggregate === undefined) {
      dataObj.approved_for_aggregate = dataObj.visibility === 'published';
    }
    if (table === 'media_albums') {
      if (dataObj.visibility !== undefined && dataObj.is_published === undefined) {
        dataObj.is_published = dataObj.visibility === 'published' || dataObj.visibility === 'members_only';
      } else if (dataObj.is_published !== undefined && dataObj.visibility === undefined) {
        dataObj.visibility = dataObj.is_published ? 'published' : 'unpublished';
      }
    }
    if (table === 'media_gallery') {
      if (dataObj.visibility !== undefined && dataObj.is_published === undefined) {
        dataObj.is_published = dataObj.visibility === 'published' || dataObj.visibility === 'members_only';
      } else if (dataObj.is_published !== undefined && dataObj.visibility === undefined) {
        dataObj.visibility = dataObj.is_published ? 'published' : 'unpublished';
      }
      if (dataObj.media_type === 'video' && typeof dataObj.media_url === 'string') {
        if (!dataObj.thumbnail_url) {
          const thumb = getCloudinaryVideoThumbnailUrl(dataObj.media_url);
          if (thumb) dataObj.thumbnail_url = thumb;
        }
        if (!dataObj.video_variants) {
          dataObj.video_variants = buildVideoVariantsForMetadata(
            dataObj.media_url,
            typeof dataObj.height === 'number' ? dataObj.height : undefined
          );
        }
      }
    }

    const cols: string[] = [];
    const placeholders: string[] = [];
    const params: unknown[] = [];

    for (const [k, v] of Object.entries(dataObj)) {
      if (!allowedCols.has(k) || v === undefined) continue;
      const norm = normalizeValue(k, v);
      params.push(norm.value);
      cols.push(k);
      placeholders.push(`$${params.length}${norm.cast}`);
    }

    if (cols.length === 0) {
      return NextResponse.json({ error: 'No valid fields provided.' }, { status: 400 });
    }

    const item = await dbQueryOne(
      `insert into public.${table} (${cols.join(', ')}) values (${placeholders.join(', ')}) returning *`,
      params
    );

    await writeAuditLog({
      actor: auth.profile,
      action: `${table.toUpperCase()}_CREATED`,
      targetTable: table,
      targetId: String(item?.id || ''),
    });

    const itemId = String(item?.id || '');
    if (itemId && body.skipPush !== true) {
      if (table === 'updates' && item?.status === 'published') {
        const isPrayer = String(item.category || '').toLowerCase().includes('prayer');
        const firstPhoto = Array.isArray(item.photos) && item.photos.length > 0 ? String(item.photos[0]) : null;
        await sendMinistryNotification({
          title: String(item.title || 'Daily Post'),
          body: String(item.body || '').slice(0, 180),
          category: isPrayer ? 'prayer_reminders' : 'announcements',
          targetUrl: `/updates/${encodeURIComponent(String(item.custom_slug || itemId))}`,
          audience: 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `update-${itemId}`,
          thumbnailUrl: (item.thumbnail_url ? String(item.thumbnail_url) : firstPhoto) || null,
        }).catch(() => undefined);
      } else if (table === 'events' && item?.status !== 'draft') {
        await sendMinistryNotification({
          title: `Upcoming Event: ${String(item?.title || 'CTGM Gathering')}`,
          body: `${item?.event_date || ''} · ${item?.venue || 'CTGM Mission'}. ${String(item?.description || '').slice(0, 140)}`,
          category: 'events',
          targetUrl: '/events',
          audience: 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `event-${itemId}`,
        }).catch(() => undefined);
      } else if (table === 'sermons' && item?.visibility !== 'unpublished' && item?.visibility !== 'leaders_only') {
        await sendMinistryNotification({
          title: `New Sermon: ${String(item?.title || 'Word & Teaching')}`,
          body: `${item?.preacher || 'CTGM Ministry'} · ${item?.bible_reference || item?.sermon_date || ''}`,
          category: 'sermons',
          targetUrl: `/sermons/${encodeURIComponent(String(item?.custom_slug || itemId))}`,
          audience: 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `sermon-${itemId}`,
        }).catch(() => undefined);
      } else if (table === 'media_gallery' && item?.is_published === true && item?.visibility !== 'unpublished' && item?.visibility !== 'leaders_only') {
        const isVideo = item.media_type === 'video';
        await sendMinistryNotification({
          title: isVideo ? `New Video: ${String(item?.title || 'Ministry Video')}` : `New Photo: ${String(item?.title || 'Ministry Photo')}`,
          body: String(item?.caption || `Published in ${item?.category || 'CTGM Media'}`).slice(0, 180),
          category: 'announcements',
          targetUrl: isVideo
            ? `/media/video/${encodeURIComponent(String(item?.custom_slug || itemId))}`
            : `/media/photo/${encodeURIComponent(String(item?.custom_slug || itemId))}`,
          audience: item?.visibility === 'members_only' ? 'members' : 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `media-${itemId}`,
        }).catch(() => undefined);
      } else if (table === 'media_albums' && item?.is_published === true && item?.visibility !== 'unpublished' && item?.visibility !== 'leaders_only') {
        await sendMinistryNotification({
          title: `New Group Photos: ${String(item?.title || 'Photo Album')}`,
          body: String(item?.description || `Browse new photos in ${item?.title || 'this album'}.`).slice(0, 180),
          category: 'announcements',
          targetUrl: `/media/album/${encodeURIComponent(String(item?.custom_slug || itemId))}`,
          audience: item?.visibility === 'members_only' ? 'members' : 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `album-${itemId}`,
        }).catch(() => undefined);
      } else if (table === 'scriptures' && item?.visibility !== 'unpublished' && item?.visibility !== 'leaders_only') {
        await sendMinistryNotification({
          title: `Daily Scripture: ${String(item?.bible_book || '')} ${String(item?.chapter_verse || '')}`.trim(),
          body: String(item?.reflection || item?.scripture_text || '').slice(0, 180),
          category: 'devotions',
          targetUrl: '/scriptures',
          audience: 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `scripture-${itemId}`,
        }).catch(() => undefined);
      } else if (table === 'projects' && item?.visibility !== 'unpublished' && item?.visibility !== 'leaders_only') {
        await sendMinistryNotification({
          title: `Project Update: ${String(item?.name || 'CTGM Project')}`,
          body: String(item?.description || `${item?.location || 'CTGM'} · ${item?.status || 'active'}`).slice(0, 180),
          category: 'announcements',
          targetUrl: '/ministry?tab=projects',
          audience: 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `project-${itemId}`,
        }).catch(() => undefined);
      } else if (table === 'ministry_impact' && item?.visibility !== 'unpublished' && item?.visibility !== 'leaders_only' && item?.approved_for_aggregate !== false) {
        const isTestimony = item?.record_type === 'testimony';
        await sendMinistryNotification({
          title: isTestimony
            ? `New Testimony: ${String(item?.title || item?.location || 'CTGM')}`
            : `Mission Report: ${String(item?.title || item?.location || 'CTGM')}`,
          body: String(item?.description || `${item?.location || ''} · ${item?.count || 1} recorded`).slice(0, 180),
          category: 'announcements',
          targetUrl: '/ministry?tab=impact',
          audience: 'all',
          senderId: actorUuid,
          senderName: auth.profile.full_name,
          dedupeKey: `impact-${itemId}`,
        }).catch(() => undefined);
      }
    }

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create record.' },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Neon database is not configured in Environment Variables (DATABASE_URL).' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const table = String(body.table || '');
    const id = body.id;
    const payload = (body.payload || {}) as Record<string, unknown>;

    let perm = RESOURCE_PERMISSIONS[table];
    if (table === 'organization_settings' && payload.theme_config && Object.keys(payload).length === 1) {
      perm = 'theme.manage';
    }
    if (table === 'organization_settings' && payload.mpesa_config && Object.keys(payload).length === 1) {
      perm = 'mpesa.manage';
    }
    if (table === 'organization_settings' && payload.section_visibility && Object.keys(payload).length === 1) {
      perm = 'sections.publish';
    }

    const allowedCols = TABLE_COLUMNS[table];
    if (!perm || !allowedCols) {
      return NextResponse.json({ error: 'Unsupported resource.' }, { status: 400 });
    }

    const auth = await requirePermission(perm);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const sectionEditableTables = new Set(['ministry_impact', 'projects', 'scriptures', 'media_albums', 'media_gallery']);
    if (
      !canRectifyExisting(auth.profile) &&
      !sectionEditableTables.has(table) &&
      !(table === 'organization_settings' && payload.section_visibility)
    ) {
      return NextResponse.json(
        { error: 'Only the Manager or a permitted leader can edit existing records. You may key in new information.' },
        { status: 403 }
      );
    }

    const targetId = table === 'organization_settings' ? 1 : id;
    if (!targetId) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });

    const dataObj: Record<string, unknown> =
      table === 'organization_settings' ? { ...payload, updated_at: new Date().toISOString() } : { ...payload };
    if (table === 'ministry_impact' && dataObj.visibility !== undefined && dataObj.approved_for_aggregate === undefined) {
      dataObj.approved_for_aggregate = dataObj.visibility === 'published';
    }
    if (table === 'media_albums') {
      if (dataObj.visibility !== undefined && dataObj.is_published === undefined) {
        dataObj.is_published = dataObj.visibility === 'published' || dataObj.visibility === 'members_only';
      } else if (dataObj.is_published !== undefined && dataObj.visibility === undefined) {
        dataObj.visibility = dataObj.is_published ? 'published' : 'unpublished';
      }
    }
    if (table === 'media_gallery') {
      if (dataObj.visibility !== undefined && dataObj.is_published === undefined) {
        dataObj.is_published = dataObj.visibility === 'published' || dataObj.visibility === 'members_only';
      } else if (dataObj.is_published !== undefined && dataObj.visibility === undefined) {
        dataObj.visibility = dataObj.is_published ? 'published' : 'unpublished';
      }
      if (dataObj.media_type === 'video' && typeof dataObj.media_url === 'string') {
        if (!dataObj.thumbnail_url) {
          const thumb = getCloudinaryVideoThumbnailUrl(dataObj.media_url);
          if (thumb) dataObj.thumbnail_url = thumb;
        }
        if (!dataObj.video_variants) {
          dataObj.video_variants = buildVideoVariantsForMetadata(
            dataObj.media_url,
            typeof dataObj.height === 'number' ? dataObj.height : undefined
          );
        }
      }
    }

    // Fallback items (e.g. "bl-3", "auto-sc-...", "brochure-sc-...") aren't UUIDs yet: insert them into Neon cleanly
    if (table !== 'organization_settings' && !isUuid(targetId)) {
      const actorUuid = getActorUuid(auth.profile);
      const insertObj: Record<string, unknown> = { ...dataObj };
      if (allowedCols.has('created_by') && insertObj.created_by === undefined) {
        insertObj.created_by = actorUuid;
      }
      const cols: string[] = [];
      const placeholders: string[] = [];
      const insertParams: unknown[] = [];
      for (const [k, v] of Object.entries(insertObj)) {
        if (!allowedCols.has(k) || v === undefined) continue;
        const norm = normalizeValue(k, v);
        insertParams.push(norm.value);
        cols.push(k);
        placeholders.push(`$${insertParams.length}${norm.cast}`);
      }
      if (cols.length === 0) {
        return NextResponse.json({ error: 'No valid fields provided.' }, { status: 400 });
      }
      const inserted = await dbQueryOne(
        `insert into public.${table} (${cols.join(', ')}) values (${placeholders.join(', ')}) returning *`,
        insertParams
      );
      await writeAuditLog({
        actor: auth.profile,
        action: `${table.toUpperCase()}_PERSISTED_FROM_FALLBACK`,
        targetTable: table,
        targetId: String(inserted?.id || ''),
      });
      return NextResponse.json({ item: inserted });
    }

    const sets: string[] = [];
    const params: unknown[] = [];

    for (const [k, v] of Object.entries(dataObj)) {
      if (!allowedCols.has(k) || v === undefined) continue;
      const norm = normalizeValue(k, v);
      params.push(norm.value);
      sets.push(`${k} = $${params.length}${norm.cast}`);
    }

    if (sets.length === 0) {
      return NextResponse.json({ error: 'No valid update fields.' }, { status: 400 });
    }

    if (table === 'organization_settings') {
      await dbQuery(`insert into public.organization_settings (id) values (1) on conflict (id) do nothing`);
    }

    params.push(targetId);
    const item = await dbQueryOne(
      `update public.${table} set ${sets.join(', ')} where id = $${params.length} returning *`,
      params
    );

    if (!item) return NextResponse.json({ error: 'Record not found.' }, { status: 404 });

    await writeAuditLog({
      actor: auth.profile,
      action: `${table.toUpperCase()}_UPDATED`,
      targetTable: table,
      targetId: String(targetId),
    });

    return NextResponse.json({ item });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update record.' },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured.' }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const table = String(searchParams.get('table') || '');
  const id = searchParams.get('id');

  const perm = RESOURCE_PERMISSIONS[table];
  if (!perm || table === 'organization_settings' || !TABLE_COLUMNS[table]) {
    return NextResponse.json({ error: 'Cannot delete this resource.' }, { status: 400 });
  }
  if (!id) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });

  const auth = await requirePermission(perm);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const sectionDeletableTables = new Set(['ministry_impact', 'media_albums', 'media_gallery', 'projects', 'scriptures']);
  if (!canRectifyExisting(auth.profile) && !sectionDeletableTables.has(table)) {
    return NextResponse.json(
      { error: 'Only the Manager or a permitted leader can delete existing records.' },
      { status: 403 }
    );
  }

  if (!isUuid(id)) {
    return NextResponse.json({ ok: true });
  }

  await dbQuery(`delete from public.${table} where id = $1`, [id]);

  await writeAuditLog({
    actor: auth.profile,
    action: `${table.toUpperCase()}_DELETED`,
    targetTable: table,
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
