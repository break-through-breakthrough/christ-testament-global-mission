import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { canRectifyExisting } from '@/lib/permissions';

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ minutes: [] });
  }

  const auth = await requirePermission('minutes.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim().toLowerCase() || '';

  let minutes = await dbQuery<Record<string, unknown>>(
    `select * from public.leadership_minutes order by meeting_date desc, created_at desc limit 250`
  );

  if (q) {
    minutes = minutes.filter(
      (m) =>
        String(m.meeting_title || '').toLowerCase().includes(q) ||
        String(m.discussions || '').toLowerCase().includes(q) ||
        String(m.resolutions || '').toLowerCase().includes(q) ||
        String(m.action_points || '').toLowerCase().includes(q) ||
        String(m.chairperson || '').toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ minutes });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database is not configured yet.' }, { status: 503 });
  }

  const auth = await requirePermission('minutes.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const meetingTitle = String(body.meeting_title || '').trim();
  const meetingDate = String(body.meeting_date || '').trim();
  const discussions = String(body.discussions || '').trim();

  if (!meetingTitle || !meetingDate || !discussions) {
    return NextResponse.json(
      { error: 'Meeting title, meeting date, and discussions/decisions are required.' },
      { status: 400 }
    );
  }

  const item = await dbQueryOne<{ id: string }>(
    `insert into public.leadership_minutes
       (meeting_title, meeting_date, venue, chairperson, secretary, attendees, agenda, discussions, resolutions, action_points, next_meeting_date, created_by)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     returning *`,
    [
      meetingTitle,
      meetingDate,
      body.venue || null,
      body.chairperson || null,
      body.secretary || auth.profile.full_name,
      body.attendees || null,
      body.agenda || null,
      discussions,
      body.resolutions || null,
      body.action_points || null,
      body.next_meeting_date || null,
      getActorUuid(auth.profile),
    ]
  );

  await writeAuditLog({
    actor: auth.profile,
    action: 'LEADERSHIP_MINUTES_CREATED',
    targetTable: 'leadership_minutes',
    targetId: String(item?.id || ''),
    details: { meetingTitle, meetingDate },
  });

  return NextResponse.json({ minute: item }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requirePermission('minutes.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const id = String(body.id || '');
  if (!id) return NextResponse.json({ error: 'Minutes record id is required.' }, { status: 400 });

  const allowed = [
    'meeting_title',
    'meeting_date',
    'venue',
    'chairperson',
    'secretary',
    'attendees',
    'agenda',
    'discussions',
    'resolutions',
    'action_points',
    'next_meeting_date',
  ];

  const sets: string[] = ['updated_at = now()'];
  const params: unknown[] = [];

  for (const key of allowed) {
    if (body[key] !== undefined) {
      params.push(body[key] === '' ? null : body[key]);
      sets.push(`${key} = $${params.length}`);
    }
  }

  params.push(id);
  const minute = await dbQueryOne(
    `update public.leadership_minutes set ${sets.join(', ')} where id = $${params.length} returning *`,
    params
  );

  if (!minute) return NextResponse.json({ error: 'Minutes record not found.' }, { status: 404 });

  await writeAuditLog({
    actor: auth.profile,
    action: 'LEADERSHIP_MINUTES_UPDATED',
    targetTable: 'leadership_minutes',
    targetId: id,
  });

  return NextResponse.json({ minute });
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requirePermission('minutes.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      { error: 'Only the Manager or a permitted leader can delete existing minutes records.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Minutes record id is required.' }, { status: 400 });

  await dbQuery(`delete from public.leadership_minutes where id = $1`, [id]);

  await writeAuditLog({
    actor: auth.profile,
    action: 'LEADERSHIP_MINUTES_DELETED',
    targetTable: 'leadership_minutes',
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
