import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, getSessionUserProfile, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { canRectifyExisting, hasPermission } from '@/lib/permissions';

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ records: [] });
  }

  const profile = await getSessionUserProfile();
  const canViewPhones = hasPermission(profile, 'attendance.view_phones');
  const { searchParams } = new URL(request.url);

  const date = searchParams.get('date');
  const month = searchParams.get('month');
  const year = searchParams.get('year');
  const church = searchParams.get('church');
  const meeting = searchParams.get('meeting');
  const eventId = searchParams.get('eventId');
  const q = searchParams.get('q')?.trim().toLowerCase();

  const where: string[] = [];
  const params: unknown[] = [];

  if (date) {
    params.push(date);
    where.push(`attendance_date = $${params.length}`);
  }
  if (month) {
    params.push(`${month}-01`, `${month}-31`);
    where.push(`attendance_date >= $${params.length - 1} and attendance_date <= $${params.length}`);
  }
  if (year) {
    params.push(`${year}-01-01`, `${year}-12-31`);
    where.push(`attendance_date >= $${params.length - 1} and attendance_date <= $${params.length}`);
  }
  if (church) {
    params.push(`%${church}%`);
    where.push(`church_name ilike $${params.length}`);
  }
  if (meeting) {
    params.push(meeting);
    where.push(`meeting_title = $${params.length}`);
  }
  if (eventId) {
    params.push(eventId);
    where.push(`event_id = $${params.length}`);
  }

  const table = canViewPhones ? 'public.attendance_records' : 'public.public_attendance_view';
  const sqlWhere = where.length > 0 ? `where ${where.join(' and ')}` : '';
  const [rawRecords, dailyGroups, missionNames] = await Promise.all([
    dbQuery<Record<string, unknown>>(
      `select * from ${table} ${sqlWhere} order by attendance_date desc, created_at desc limit 500`,
      params
    ),
    dbQuery<{ attendance_date: string; meeting_title: string; total_count: string; present_count: string }>(
      `select attendance_date, meeting_title,
              count(*)::text as total_count,
              count(*) filter (where status = 'Present')::text as present_count
       from public.public_attendance_view
       group by attendance_date, meeting_title
       order by attendance_date desc, meeting_title asc
       limit 120`
    ),
    dbQuery<{ meeting_title: string }>(
      `select distinct meeting_title from public.public_attendance_view order by meeting_title asc`
    ),
  ]);

  let records = rawRecords;
  if (q) {
    records = records.filter(
      (r) =>
        String(r.participant_name || '').toLowerCase().includes(q) ||
        String(r.church_name || '').toLowerCase().includes(q) ||
        String(r.meeting_title || '').toLowerCase().includes(q)
    );
  }

  return NextResponse.json({
    records,
    canViewPhones,
    dailyGroups: dailyGroups.map((g) => ({
      attendance_date: g.attendance_date,
      meeting_title: g.meeting_title,
      total_count: Number(g.total_count || 0),
      present_count: Number(g.present_count || 0),
    })),
    missions: missionNames.map((m) => m.meeting_title).filter(Boolean),
  });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requirePermission('attendance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const participantName = String(body.participant_name || '').trim();
  const churchName = String(body.church_name || '').trim();
  const meetingTitle = String(body.meeting_title || '').trim();
  const attendanceDate = String(body.attendance_date || '').trim();

  if (!participantName || !churchName || !meetingTitle || !attendanceDate) {
    return NextResponse.json(
      { error: 'Participant name, church name, meeting/event title, and attendance date are required.' },
      { status: 400 }
    );
  }

  try {
    const data = await dbQueryOne<{ id: string }>(
      `insert into public.attendance_records
         (participant_name, church_name, church_location, phone_number, event_id, meeting_title, attendance_date, status, category, remarks, recorded_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       returning *`,
      [
        participantName,
        churchName,
        body.church_location || null,
        body.phone_number || null,
        body.event_id || null,
        meetingTitle,
        attendanceDate,
        body.status || 'Present',
        body.category || 'Member',
        body.remarks || null,
        getActorUuid(auth.profile),
      ]
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'ATTENDANCE_CREATED',
      targetTable: 'attendance_records',
      targetId: String(data?.id || ''),
      details: { participantName, churchName, attendanceDate },
    });

    return NextResponse.json({ record: data }, { status: 201 });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr.code === '23505') {
      return NextResponse.json(
        { error: 'Duplicate prevented: This participant is already recorded for this meeting and date.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: pgErr.message || 'Could not add record.' }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requirePermission('attendance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      { error: 'Only the Manager or a permitted leader can edit existing attendance records.' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const id = String(body.id || '');
  if (!id) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });

  const allowed = [
    'participant_name',
    'church_name',
    'church_location',
    'phone_number',
    'event_id',
    'meeting_title',
    'attendance_date',
    'status',
    'category',
    'remarks',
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
  try {
    const data = await dbQueryOne(
      `update public.attendance_records set ${sets.join(', ')} where id = $${params.length} returning *`,
      params
    );

    await writeAuditLog({
      actor: auth.profile,
      action: 'ATTENDANCE_UPDATED',
      targetTable: 'attendance_records',
      targetId: id,
    });

    return NextResponse.json({ record: data });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr.code === '23505') {
      return NextResponse.json(
        { error: 'Duplicate prevented: Participant already exists on that meeting date.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: pgErr.message || 'Update failed.' }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }

  const auth = await requirePermission('attendance.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!canRectifyExisting(auth.profile)) {
    return NextResponse.json(
      { error: 'Only the Manager or a permitted leader can delete existing attendance records.' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });

  await dbQuery(`delete from public.attendance_records where id = $1`, [id]);

  await writeAuditLog({
    actor: auth.profile,
    action: 'ATTENDANCE_DELETED',
    targetTable: 'attendance_records',
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
