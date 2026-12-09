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

function parseStrictDate(val: unknown, fallback: string): { date: string; valid: boolean } {
  const s = String(val ?? '').trim();
  if (!s) return { date: fallback, valid: true };
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { date: s, valid: true };
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return { date: parsed.toISOString().slice(0, 10), valid: true };
  }
  return { date: fallback, valid: false };
}

function pick(
  row: Record<string, unknown>,
  columnMap: Record<string, string> | undefined,
  targetField: string,
  ...fallbackKeys: string[]
): string {
  const mappedCol = columnMap?.[targetField];
  if (mappedCol && row[mappedCol] !== undefined && row[mappedCol] !== null) {
    const val = String(row[mappedCol]).trim();
    if (val !== '') return val;
  }

  const lowered = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowered.set(k.trim().toLowerCase().replace(/[\s_-]+/g, ''), v);
  }
  for (const key of [targetField, ...fallbackKeys]) {
    const val = lowered.get(key.toLowerCase().replace(/[\s_-]+/g, ''));
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export interface ImportRowError {
  row: number;
  reason: string;
  label?: string;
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
  const columnMap =
    body.columnMap && typeof body.columnMap === 'object'
      ? (body.columnMap as Record<string, string>)
      : undefined;
  const updateExisting = Boolean(body.updateExisting);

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
  let updatedCount = 0;
  let skippedInvalid = 0;
  let duplicateSkipped = 0;
  const errors: ImportRowError[] = [];

  try {
    if (target === 'attendance') {
      table = 'attendance_records';
      const seenBatch = new Set<string>();

      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const rowNum = idx + 1;
        const participant_name = pick(r, columnMap, 'participant_name', 'participant', 'full_name', 'name');
        const church_name = pick(r, columnMap, 'church_name', 'church', 'assembly');
        const meeting_title =
          pick(r, columnMap, 'meeting_title', 'meeting', 'event', 'service') || 'Ministry Service';
        const rawDate = pick(r, columnMap, 'attendance_date', 'date');
        const parsedDate = parseStrictDate(rawDate, today);
        const phone = pick(r, columnMap, 'phone_number', 'phone', 'mobile');

        if (!participant_name || !church_name) {
          skippedInvalid++;
          errors.push({
            row: rowNum,
            label: participant_name || `Row ${rowNum}`,
            reason: !participant_name ? 'Missing Participant Name' : 'Missing Church / Assembly Name',
          });
          continue;
        }
        if (!parsedDate.valid) {
          skippedInvalid++;
          errors.push({
            row: rowNum,
            label: participant_name,
            reason: `Unrecognized attendance_date ("${rawDate}")`,
          });
          continue;
        }
        if (phone && phone.replace(/[\s+()-]/g, '').length < 7) {
          skippedInvalid++;
          errors.push({
            row: rowNum,
            label: participant_name,
            reason: `Invalid phone number format ("${phone}")`,
          });
          continue;
        }

        const dedupeKey = `${participant_name.trim().toLowerCase()}|${meeting_title.trim().toLowerCase()}|${parsedDate.date}`;
        if (!updateExisting && seenBatch.has(dedupeKey)) {
          duplicateSkipped++;
          continue;
        }
        seenBatch.add(dedupeKey);

        if (updateExisting) {
          const res = await dbQuery<{ is_insert: boolean }>(
            `insert into public.attendance_records
               (participant_name, church_name, church_location, phone_number, meeting_title, attendance_date, status, category, remarks, recorded_by)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
             on conflict (participant_name_normalized, meeting_title, attendance_date) do update set
               church_name = excluded.church_name,
               church_location = coalesce(excluded.church_location, public.attendance_records.church_location),
               phone_number = coalesce(excluded.phone_number, public.attendance_records.phone_number),
               status = excluded.status,
               category = excluded.category,
               remarks = coalesce(excluded.remarks, public.attendance_records.remarks),
               recorded_by = excluded.recorded_by
             returning (xmax = 0) as is_insert`,
            [
              participant_name,
              church_name,
              pick(r, columnMap, 'church_location', 'location') || null,
              phone || null,
              meeting_title,
              parsedDate.date,
              pick(r, columnMap, 'status') || 'Present',
              pick(r, columnMap, 'category', 'group') || 'Member',
              pick(r, columnMap, 'remarks', 'notes') || null,
              actorUuid,
            ]
          );
          if (res[0]?.is_insert) insertedCount++;
          else updatedCount++;
        } else {
          const inserted = await dbQuery<{ id: string }>(
            `insert into public.attendance_records
               (participant_name, church_name, church_location, phone_number, meeting_title, attendance_date, status, category, remarks, recorded_by)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
             on conflict (participant_name_normalized, meeting_title, attendance_date) do nothing
             returning id`,
            [
              participant_name,
              church_name,
              pick(r, columnMap, 'church_location', 'location') || null,
              phone || null,
              meeting_title,
              parsedDate.date,
              pick(r, columnMap, 'status') || 'Present',
              pick(r, columnMap, 'category', 'group') || 'Member',
              pick(r, columnMap, 'remarks', 'notes') || null,
              actorUuid,
            ]
          );
          if (inserted.length > 0) insertedCount++;
          else duplicateSkipped++;
        }
      }
    } else if (target === 'scriptures') {
      table = 'scriptures';
      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const bible_book = pick(r, columnMap, 'bible_book', 'book');
        const chapter_verse = pick(r, columnMap, 'chapter_verse', 'reference', 'verse');
        const scripture_text = pick(r, columnMap, 'scripture_text', 'text', 'verse_text');
        if (!bible_book || !chapter_verse || !scripture_text) {
          skippedInvalid++;
          errors.push({
            row: idx + 1,
            label: `${bible_book} ${chapter_verse}`.trim() || `Row ${idx + 1}`,
            reason: 'Missing bible_book, chapter_verse, or scripture_text',
          });
          continue;
        }
        const parsedDate = parseStrictDate(pick(r, columnMap, 'scripture_date', 'date'), today);
        await dbQuery(
          `insert into public.scriptures
             (bible_book, chapter_verse, scripture_text, translation, copyright_notice, scripture_date, reflection, prayer_title, prayer_text, is_scheduled, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10)`,
          [
            bible_book,
            chapter_verse,
            scripture_text,
            pick(r, columnMap, 'translation', 'version') || 'KJV',
            pick(r, columnMap, 'copyright_notice', 'copyright') || null,
            parsedDate.date,
            pick(r, columnMap, 'reflection', 'devotional', 'message') || null,
            pick(r, columnMap, 'prayer_title') || null,
            pick(r, columnMap, 'prayer_text') || null,
            actorUuid,
          ]
        );
        insertedCount++;
      }
    } else if (target === 'events') {
      table = 'events';
      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const title = pick(r, columnMap, 'title', 'event_title', 'event_name');
        const venue = pick(r, columnMap, 'venue', 'location');
        if (!title || !venue) {
          skippedInvalid++;
          errors.push({
            row: idx + 1,
            label: title || `Row ${idx + 1}`,
            reason: 'Missing event title or venue',
          });
          continue;
        }
        const ministers = pick(r, columnMap, 'participating_ministers', 'ministers')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const statusRaw = pick(r, columnMap, 'status').toLowerCase();
        const status = statusRaw === 'past' || statusRaw === 'cancelled' ? statusRaw : 'upcoming';
        const parsedDate = parseStrictDate(pick(r, columnMap, 'event_date', 'date'), today);
        await dbQuery(
          `insert into public.events
             (title, theme, event_date, start_time, end_time, venue, main_speaker, participating_ministers, description, status, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)`,
          [
            title,
            pick(r, columnMap, 'theme') || null,
            parsedDate.date,
            pick(r, columnMap, 'start_time', 'time') || null,
            pick(r, columnMap, 'end_time') || null,
            venue,
            pick(r, columnMap, 'main_speaker', 'speaker', 'preacher') || null,
            JSON.stringify(ministers),
            pick(r, columnMap, 'description', 'details') || null,
            status,
            actorUuid,
          ]
        );
        insertedCount++;
      }
    } else if (target === 'sermons') {
      table = 'sermons';
      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const title = pick(r, columnMap, 'title', 'sermon_title');
        const preacher = pick(r, columnMap, 'preacher', 'speaker', 'minister') || 'Ap. Fred Nyongesa';
        if (!title) {
          skippedInvalid++;
          errors.push({ row: idx + 1, reason: 'Missing sermon title' });
          continue;
        }
        const parsedDate = parseStrictDate(pick(r, columnMap, 'sermon_date', 'date'), today);
        await dbQuery(
          `insert into public.sermons
             (title, preacher, sermon_date, bible_reference, description, sermon_notes, youtube_url, facebook_url, category, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            title,
            preacher,
            parsedDate.date,
            pick(r, columnMap, 'bible_reference', 'scripture', 'reference') || null,
            pick(r, columnMap, 'description', 'summary') || null,
            pick(r, columnMap, 'sermon_notes', 'notes', 'outline') || null,
            pick(r, columnMap, 'youtube_url', 'youtube') || null,
            pick(r, columnMap, 'facebook_url', 'facebook') || null,
            pick(r, columnMap, 'category', 'topic') || 'General',
            actorUuid,
          ]
        );
        insertedCount++;
      }
    } else if (target === 'collections') {
      table = 'financial_collections';
      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const amount_kes = Number(pick(r, columnMap, 'amount_kes', 'amount', 'kes'));
        if (!Number.isFinite(amount_kes) || amount_kes <= 0) {
          skippedInvalid++;
          errors.push({ row: idx + 1, reason: 'Invalid or non-positive amount_kes' });
          continue;
        }
        const parsedDate = parseStrictDate(pick(r, columnMap, 'collection_date', 'date'), today);
        await dbQuery(
          `insert into public.financial_collections
             (collection_date, category, amount_kes, payment_method, reference, treasurer_responsible, verified, remarks, created_by)
           values ($1,$2,$3,$4,$5,$6,true,$7,$8)`,
          [
            parsedDate.date,
            pick(r, columnMap, 'category', 'type') || 'Offerings',
            amount_kes,
            pick(r, columnMap, 'payment_method', 'method', 'channel') || 'M-Pesa Paybill',
            pick(r, columnMap, 'reference', 'receipt', 'mpesa_code') || `IMP-${Date.now()}-${idx}`,
            pick(r, columnMap, 'treasurer_responsible', 'treasurer') || auth.profile.full_name,
            pick(r, columnMap, 'remarks', 'notes') || null,
            actorUuid,
          ]
        );
        insertedCount++;
      }
    } else if (target === 'impact') {
      table = 'ministry_impact';
      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const rawType = pick(r, columnMap, 'record_type', 'type').toLowerCase();
        const record_type = rawType.includes('bap')
          ? 'baptism'
          : rawType.includes('out')
          ? 'outreach'
          : rawType.includes('wel')
          ? 'welfare'
          : rawType.includes('test')
          ? 'testimony'
          : 'salvation';
        const location = pick(r, columnMap, 'location', 'place', 'church');
        const count = Number(pick(r, columnMap, 'count', 'number', 'total') || 1);
        if (!location || !Number.isFinite(count) || count <= 0) {
          skippedInvalid++;
          errors.push({ row: idx + 1, label: location || `Row ${idx + 1}`, reason: 'Missing location or invalid count' });
          continue;
        }
        const parsedDate = parseStrictDate(pick(r, columnMap, 'record_date', 'date'), today);
        await dbQuery(
          `insert into public.ministry_impact
             (record_type, title, description, category, record_date, location, count, minister_responsible, follow_up_progress, visibility, approved_for_aggregate, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'published',true,$10)`,
          [
            record_type,
            pick(r, columnMap, 'title') || `${record_type} — ${location}`,
            pick(r, columnMap, 'description') || null,
            pick(r, columnMap, 'category') || 'Outreach & Salvation',
            parsedDate.date,
            location,
            count,
            pick(r, columnMap, 'minister_responsible', 'minister', 'pastor') || null,
            pick(r, columnMap, 'follow_up_progress', 'followup') || null,
            actorUuid,
          ]
        );
        insertedCount++;
      }
    } else if (target === 'leaders') {
      table = 'leaders';
      for (let idx = 0; idx < rows.length; idx++) {
        const r = rows[idx];
        const full_name = pick(r, columnMap, 'full_name', 'name');
        const official_position = pick(r, columnMap, 'official_position', 'position', 'title', 'role');
        if (!full_name || !official_position) {
          skippedInvalid++;
          errors.push({ row: idx + 1, label: full_name || `Row ${idx + 1}`, reason: 'Missing full_name or official_position' });
          continue;
        }
        await dbQuery(
          `insert into public.leaders
             (full_name, official_position, department, hierarchy_rank, biography, responsibilities, approved_public_contact)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [
            full_name,
            official_position,
            pick(r, columnMap, 'department', 'group') || 'General Ministry',
            Number(pick(r, columnMap, 'hierarchy_rank', 'rank') || 10),
            pick(r, columnMap, 'biography', 'bio') || null,
            pick(r, columnMap, 'responsibilities') || null,
            pick(r, columnMap, 'approved_public_contact', 'contact') || null,
          ]
        );
        insertedCount++;
      }
    }

    if (insertedCount === 0 && updatedCount === 0 && duplicateSkipped === 0) {
      return NextResponse.json(
        {
          error:
            'No valid rows matched the required columns. Review column mappings or fix highlighted rows.',
          errors: errors.slice(0, 50),
        },
        { status: 400 }
      );
    }

    await writeAuditLog({
      actor: auth.profile,
      action: `EXCEL_BULK_IMPORT_${target.toUpperCase()}`,
      targetTable: table,
      details: { inserted: insertedCount, updated: updatedCount, skippedInvalid, duplicateSkipped },
    });

    return NextResponse.json({
      inserted: insertedCount,
      updated: updatedCount,
      skippedInvalid,
      duplicateSkipped,
      errors: errors.slice(0, 100),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Excel import failed.' },
      { status: 400 }
    );
  }
}
