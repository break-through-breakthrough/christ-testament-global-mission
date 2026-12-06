import { NextResponse } from 'next/server';
import { dbQuery, isDatabaseConfigured } from '@/lib/db';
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
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Neon database is not configured yet. Add DATABASE_URL in Vercel and redeploy.' },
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

  let table = '';
  let insertedCount = 0;
  let skippedInvalid = 0;
  let duplicateSkipped = 0;

  try {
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
        const inserted = await dbQuery<{ id: string }>(
          `insert into public.attendance_records
             (participant_name, church_name, church_location, phone_number, meeting_title, attendance_date, status, category, remarks, recorded_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           on conflict (participant_name_normalized, meeting_title, attendance_date) do nothing
           returning id`,
          [
            participant_name,
            church_name,
            pick(r, 'church_location', 'location') || null,
            pick(r, 'phone_number', 'phone', 'mobile') || null,
            meeting_title,
            normalizeDate(pick(r, 'attendance_date', 'date'), today),
            pick(r, 'status') || 'Present',
            pick(r, 'category', 'group') || 'Member',
            pick(r, 'remarks', 'notes') || null,
            actorUuid,
          ]
        );
        if (inserted.length > 0) insertedCount++;
        else duplicateSkipped++;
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
        await dbQuery(
          `insert into public.scriptures
             (bible_book, chapter_verse, scripture_text, translation, copyright_notice, scripture_date, reflection, is_scheduled, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,true,$8)`,
          [
            bible_book,
            chapter_verse,
            scripture_text,
            pick(r, 'translation', 'version') || 'KJV',
            pick(r, 'copyright_notice', 'copyright') || null,
            normalizeDate(pick(r, 'scripture_date', 'date'), today),
            pick(r, 'reflection', 'devotional', 'message') || null,
            actorUuid,
          ]
        );
        insertedCount++;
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
        await dbQuery(
          `insert into public.events
             (title, theme, event_date, start_time, end_time, venue, main_speaker, participating_ministers, description, status, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)`,
          [
            title,
            pick(r, 'theme') || null,
            normalizeDate(pick(r, 'event_date', 'date'), today),
            pick(r, 'start_time', 'time') || null,
            pick(r, 'end_time') || null,
            venue,
            pick(r, 'main_speaker', 'speaker', 'preacher') || null,
            JSON.stringify(ministers),
            pick(r, 'description', 'details') || null,
            status,
            actorUuid,
          ]
        );
        insertedCount++;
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
        await dbQuery(
          `insert into public.sermons
             (title, preacher, sermon_date, bible_reference, description, sermon_notes, youtube_url, facebook_url, category, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            title,
            preacher,
            normalizeDate(pick(r, 'sermon_date', 'date'), today),
            pick(r, 'bible_reference', 'scripture', 'reference') || null,
            pick(r, 'description', 'summary') || null,
            pick(r, 'sermon_notes', 'notes', 'outline') || null,
            pick(r, 'youtube_url', 'youtube') || null,
            pick(r, 'facebook_url', 'facebook') || null,
            pick(r, 'category', 'topic') || 'General',
            actorUuid,
          ]
        );
        insertedCount++;
      }
    } else if (target === 'collections') {
      table = 'financial_collections';
      for (const r of rows) {
        const amount_kes = Number(pick(r, 'amount_kes', 'amount', 'kes'));
        if (!Number.isFinite(amount_kes) || amount_kes <= 0) {
          skippedInvalid++;
          continue;
        }
        await dbQuery(
          `insert into public.financial_collections
             (collection_date, category, amount_kes, payment_method, reference, treasurer_responsible, verified, remarks, created_by)
           values ($1,$2,$3,$4,$5,$6,true,$7,$8)`,
          [
            normalizeDate(pick(r, 'collection_date', 'date'), today),
            pick(r, 'category', 'type') || 'Offerings',
            amount_kes,
            pick(r, 'payment_method', 'method', 'channel') || 'M-Pesa Paybill',
            pick(r, 'reference', 'receipt', 'mpesa_code') || `IMP-${Date.now()}`,
            pick(r, 'treasurer_responsible', 'treasurer') || auth.profile.full_name,
            pick(r, 'remarks', 'notes') || null,
            actorUuid,
          ]
        );
        insertedCount++;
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
        await dbQuery(
          `insert into public.ministry_impact
             (record_type, record_date, location, count, minister_responsible, follow_up_progress, approved_for_aggregate, created_by)
           values ($1,$2,$3,$4,$5,$6,true,$7)`,
          [
            record_type,
            normalizeDate(pick(r, 'record_date', 'date'), today),
            location,
            count,
            pick(r, 'minister_responsible', 'minister', 'pastor') || null,
            pick(r, 'follow_up_progress', 'followup') || null,
            actorUuid,
          ]
        );
        insertedCount++;
      }
    } else if (target === 'leaders') {
      table = 'leaders';
      for (const r of rows) {
        const full_name = pick(r, 'full_name', 'name');
        const official_position = pick(r, 'official_position', 'position', 'title', 'role');
        if (!full_name || !official_position) {
          skippedInvalid++;
          continue;
        }
        await dbQuery(
          `insert into public.leaders
             (full_name, official_position, department, hierarchy_rank, biography, responsibilities, approved_public_contact)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [
            full_name,
            official_position,
            pick(r, 'department', 'group') || 'General Ministry',
            Number(pick(r, 'hierarchy_rank', 'rank') || 10),
            pick(r, 'biography', 'bio') || null,
            pick(r, 'responsibilities') || null,
            pick(r, 'approved_public_contact', 'contact') || null,
          ]
        );
        insertedCount++;
      }
    }

    if (insertedCount === 0 && duplicateSkipped === 0) {
      return NextResponse.json(
        { error: 'No valid rows matched the required columns. Download the Sample Excel Template to check column names.' },
        { status: 400 }
      );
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
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Excel import failed.' },
      { status: 400 }
    );
  }
}
