import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getActorUuid, getSessionUserProfile, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { canRectifyExisting, hasPermission } from '@/lib/permissions';

export async function GET(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ records: [] });
  }
  const profile = await getSessionUserProfile();
  const canViewPhones = hasPermission(profile, 'attendance.view_phones');
  const { searchParams } = new URL(request.url);

  const date = searchParams.get('date');
  const month = searchParams.get('month'); // YYYY-MM
  const year = searchParams.get('year'); // YYYY
  const church = searchParams.get('church');
  const eventId = searchParams.get('eventId');
  const q = searchParams.get('q')?.trim().toLowerCase();

  const admin = createAdminSupabase();
  let query = admin
    .from(canViewPhones ? 'attendance_records' : 'public_attendance_view')
    .select('*')
    .order('attendance_date', { ascending: false });

  if (date) query = query.eq('attendance_date', date);
  if (month) query = query.gte('attendance_date', `${month}-01`).lte('attendance_date', `${month}-31`);
  if (year) query = query.gte('attendance_date', `${year}-01-01`).lte('attendance_date', `${year}-12-31`);
  if (church) query = query.ilike('church_name', `%${church}%`);
  if (eventId) query = query.eq('event_id', eventId);

  const { data, error } = await query.limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let records = data || [];
  if (q) {
    records = records.filter(
      (r) =>
        r.participant_name?.toLowerCase().includes(q) ||
        r.church_name?.toLowerCase().includes(q) ||
        r.meeting_title?.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ records, canViewPhones });
}

export async function POST(request: Request) {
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

  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from('attendance_records')
    .insert({
      participant_name: participantName,
      church_name: churchName,
      church_location: body.church_location || null,
      phone_number: body.phone_number || null,
      event_id: body.event_id || null,
      meeting_title: meetingTitle,
      attendance_date: attendanceDate,
      status: body.status || 'Present',
      category: body.category || 'Member',
      remarks: body.remarks || null,
      recorded_by: getActorUuid(auth.profile),
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Duplicate prevented: This participant is already recorded for this meeting and date.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await writeAuditLog({
    actor: auth.profile,
    action: 'ATTENDANCE_CREATED',
    targetTable: 'attendance_records',
    targetId: data.id,
    details: { participantName, churchName, attendanceDate },
  });

  return NextResponse.json({ record: data }, { status: 201 });
}

export async function PATCH(request: Request) {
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

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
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
  for (const key of allowed) {
    if (body[key] !== undefined) patch[key] = body[key];
  }

  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from('attendance_records')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Duplicate prevented: Participant already exists on that meeting date.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await writeAuditLog({
    actor: auth.profile,
    action: 'ATTENDANCE_UPDATED',
    targetTable: 'attendance_records',
    targetId: id,
    details: patch,
  });

  return NextResponse.json({ record: data });
}

export async function DELETE(request: Request) {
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

  const admin = createAdminSupabase();
  const { error } = await admin.from('attendance_records').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    actor: auth.profile,
    action: 'ATTENDANCE_DELETED',
    targetTable: 'attendance_records',
    targetId: id,
  });

  return NextResponse.json({ ok: true });
}
