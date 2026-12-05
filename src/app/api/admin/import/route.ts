import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';

type ImportTarget =
  | 'attendance'
  | 'scriptures'
  | 'events'
  | 'sermons'
  | 'collections'
  | 'impact'
  | 'leaders';

const TARGET_PERMISSIONS: Record<ImportTarget, string> = {
  attendance: 'attendance.manage',
  scriptures: 'scriptures.manage',
  events: 'events.manage',
  sermons: 'media.manage',
  collections: 'finance.manage',
  impact: 'impact.manage',
  leaders: 'leaders.manage',
};

function normalizeDate(val: unknown, fallback: string): string {
  const s = String(val ?? '').trim();
  if (!s) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return fallback;
}

function pick(row: Record<string, unknown>, ...keys: string[]): string {
  const lowered = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowered.set(k.trim().toLowerCase().replace(/[\s_-]+/g, ''), v);
  }
  for (const key of keys) {
    const val = lowered.get(key.toLowerCase().replace(/[\s_-]+/g, ''));
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured yet. Add your Supabase environment variables in Vercel and redeploy.' },
      { status: 503 }
    );
  }

  const body = await request.json();
  const target = body.target as ImportTarget;
  const rows = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]) : [];

  const perm = TARGET_PERMISSIONS[target];
  if (!perm) {
    return NextResponse.json({ error: 'Unsupported Excel import target.' }, { status: 400 });
  }
  if (rows.length === 0) {
    return NextResponse.json({ error: 'No rows found in the uploaded sheet.' }, { status: 400 });
  }
  if (rows.length > 1500) {
    return NextResponse.json(
      { error: 'Maximum 1,500 rows per upload batch. Please split larger workbooks.' },
      { status: 400 }
    );
  }

  const auth = await requirePermission(perm);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const actorUuid = getActorUuid(auth.profile);
  const today = new Date().toISOString().slice(0, 10);
  const admin = createAdminSupabase();

  let table = '';
  const prepared: Record<string, unknown>[] = [];
  let skippedInvalid = 0;

  if (target === 'attendance') {
    table = 'attendance_records';
    for (const r of rows) {
      const participant_name = pick(r, 'participant_name', 'participant', 'full_name', 'name');
      const church_name = pick(r, 'church_name', 'church', 'assembly');
      const meeting_title = pick(r, 'meeting_title', 'meeting', 'event', 'service') || 'Ministry Service';
      if (!participant_name || !church_name) {
        skippedInvalid++;
        continue;
      }
      prepared.push({
        participant_name,
        church_name,
        church_location: pick(r, 'church_location', 'location') || null,
        phone_number: pick(r, 'phone_number', 'phone', 'mobile') || null,
        meeting_title,
        attendance_date: normalizeDate(pick(r, 'attendance_date', 'date'), today),
        status: pick(r, 'status') || 'Present',
        category: pick(r, 'category', 'group') || 'Member',
        remarks: pick(r, 'remarks', 'notes') || null,
        recorded_by: actorUuid,
      });
    }
  } else if (target === 'scriptures') {
    table = 'scriptures';
    for (const r of rows) {
      const bible_book = pick(r, 'bible_book', 'book');
      const chapter_verse = pick(r, 'chapter_verse', 'reference', 'verse');
      const scripture_text = pick(r, 'scripture_text', 'text', 'verse_text');
      if (!bible_book || !chapter_verse || !scripture_text) {
        skippedInvalid++;
        continue;
      }
      prepared.push({
        bible_book,
        chapter_verse,
        scripture_text,
        translation: pick(r, 'translation', 'version') || 'KJV',
        copyright_notice: pick(r, 'copyright_notice', 'copyright') || null,
        scripture_date: normalizeDate(pick(r, 'scripture_date', 'date'), today),
        reflection: pick(r, 'reflection', 'devotional', 'message') || null,
        is_scheduled: true,
        created_by: actorUuid,
      });
    }
  } else if (target === 'events') {
    table = 'events';
    for (const r of rows) {
      const title = pick(r, 'title', 'event_title', 'event_name');
      const venue = pick(r, 'venue', 'location');
      if (!title || !venue) {
        skippedInvalid++;
        continue;
      }
      const ministers = pick(r, 'participating_ministers', 'ministers')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const statusRaw = pick(r, 'status').toLowerCase();
      const status = statusRaw === 'past' || statusRaw === 'cancelled' ? statusRaw : 'upcoming';
      prepared.push({
        title,
        theme: pick(r, 'theme') || null,
        event_date: normalizeDate(pick(r, 'event_date', 'date'), today),
        start_time: pick(r, 'start_time', 'time') || null,
        end_time: pick(r, 'end_time') || null,
        venue,
        main_speaker: pick(r, 'main_speaker', 'speaker', 'preacher') || null,
        participating_ministers: ministers,
        description: pick(r, 'description', 'details') || null,
        status,
        created_by: actorUuid,
      });
    }
  } else if (target === 'sermons') {
    table = 'sermons';
    for (const r of rows) {
      const title = pick(r, 'title', 'sermon_title');
      const preacher = pick(r, 'preacher', 'speaker', 'minister') || 'Ap. Fred Nyongesa';
      if (!title) {
        skippedInvalid++;
        continue;
      }
      prepared.push({
        title,
        preacher,
        sermon_date: normalizeDate(pick(r, 'sermon_date', 'date'), today),
        bible_reference: pick(r, 'bible_reference', 'scripture', 'reference') || null,
        description: pick(r, 'description', 'summary') || null,
        sermon_notes: pick(r, 'sermon_notes', 'notes', 'outline') || null,
        youtube_url: pick(r, 'youtube_url', 'youtube') || null,
        facebook_url: pick(r, 'facebook_url', 'facebook') || null,
        category: pick(r, 'category', 'topic') || 'General',
        created_by: actorUuid,
      });
    }
  } else if (target === 'collections') {
    table = 'financial_collections';
    for (const r of rows) {
      const amount_kes = Number(pick(r, 'amount_kes', 'amount', 'kes'));
      const category = pick(r, 'category', 'type') || 'Offerings';
      const payment_method = pick(r, 'payment_method', 'method', 'channel') || 'M-Pesa Paybill';
      const reference = pick(r, 'reference', 'receipt', 'mpesa_code') || `IMP-${Date.now()}`;
      if (!Number.isFinite(amount_kes) || amount_kes <= 0) {
        skippedInvalid++;
        continue;
      }
      prepared.push({
        collection_date: normalizeDate(pick(r, 'collection_date', 'date'), today),
        category,
        amount_kes,
        payment_method,
        reference,
        treasurer_responsible: pick(r, 'treasurer_responsible', 'treasurer') || auth.profile.full_name,
        verified: true,
        remarks: pick(r, 'remarks', 'notes') || null,
        created_by: actorUuid,
      });
    }
  } else if (target === 'impact') {
    table = 'ministry_impact';
    for (const r of rows) {
      const rawType = pick(r, 'record_type', 'type').toLowerCase();
      const record_type = rawType.includes('bap') ? 'baptism' : 'salvation';
      const location = pick(r, 'location', 'place', 'church');
      const count = Number(pick(r, 'count', 'number', 'total') || 1);
      if (!location || !Number.isFinite(count) || count <= 0) {
        skippedInvalid++;
        continue;
      }
      prepared.push({
        record_type,
        record_date: normalizeDate(pick(r, 'record_date', 'date'), today),
        location,
        count,
        minister_responsible: pick(r, 'minister_responsible', 'minister', 'pastor') || null,
        follow_up_progress: pick(r, 'follow_up_progress', 'followup') || null,
        approved_for_aggregate: true,
        created_by: actorUuid,
      });
    }
  } else if (target === 'leaders') {
    table = 'leaders';
    for (const r of rows) {
      const full_name = pick(r, 'full_name', 'name');
      const official_position = pick(r, 'official_position', 'position', 'title', 'role');
      const department = pick(r, 'department', 'group') || 'General Ministry';
      if (!full_name || !official_position) {
        skippedInvalid++;
        continue;
      }
      prepared.push({
        full_name,
        official_position,
        department,
        hierarchy_rank: Number(pick(r, 'hierarchy_rank', 'rank') || 10),
        biography: pick(r, 'biography', 'bio') || null,
        responsibilities: pick(r, 'responsibilities') || null,
        approved_public_contact: pick(r, 'approved_public_contact', 'contact') || null,
      });
    }
  }

  if (prepared.length === 0) {
    return NextResponse.json(
      { error: 'No valid rows matched the required columns. Download the Sample Excel Template to verify column names.' },
      { status: 400 }
    );
  }

  let insertedCount = 0;
  let duplicateSkipped = 0;

  // Insert in chunks of 100; if attendance duplicate occurs, fall back per row
  for (let i = 0; i < prepared.length; i += 100) {
    const chunk = prepared.slice(i, i + 100);
    const { error } = await admin.from(table).insert(chunk);
    if (!error) {
      insertedCount += chunk.length;
    } else if (target === 'attendance' && error.code === '23505') {
      for (const single of chunk) {
        const { error: singleErr } = await admin.from(table).insert(single);
        if (!singleErr) insertedCount++;
        else if (singleErr.code === '23505') duplicateSkipped++;
        else return NextResponse.json({ error: singleErr.message }, { status: 400 });
      }
    } else {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }

  await writeAuditLog({
    actor: auth.profile,
    action: `EXCEL_BULK_IMPORT_${target.toUpperCase()}`,
    targetTable: table,
    details: { inserted: insertedCount, skippedInvalid, duplicateSkipped },
  });

  return NextResponse.json({
    inserted: insertedCount,
    skippedInvalid,
    duplicateSkipped,
  });
}
