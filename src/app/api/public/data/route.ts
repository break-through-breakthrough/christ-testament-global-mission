import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getSessionUserProfile } from '@/lib/auth-server';
import {
  BROCHURE_FALLBACK_LEADERS,
  BROCHURE_FALLBACK_SCRIPTURES,
  BROCHURE_FALLBACK_WORSHIP_MEMBERS,
  DEFAULT_ORGANIZATION_PLACEHOLDER,
} from '@/lib/defaults';
import { isLeadershipRole } from '@/lib/permissions';
import type { OrganizationSettings } from '@/lib/types';

export async function GET() {
  const profile = await getSessionUserProfile();

  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({
      supabaseConfigured: false,
      user: profile,
      organization: DEFAULT_ORGANIZATION_PLACEHOLDER,
      scriptures: BROCHURE_FALLBACK_SCRIPTURES,
      events: [],
      leaders: BROCHURE_FALLBACK_LEADERS,
      departments: [
        {
          id: 'dept-pw',
          name: 'Praise and Worship Department',
          leader_name: 'Jack Otieno',
          description: 'Coordinated by Jack Otieno and Ass. Prudence Shalom with Rashid Jomo on instruments.',
          rehearsal_schedule: 'Configured in Manager Studio',
          worship_schedule: 'Sunday & Online Services',
        },
      ],
      worshipMembers: BROCHURE_FALLBACK_WORSHIP_MEMBERS,
      worshipSongs: [],
      projects: [],
      sermons: [],
      media: [],
      updates: [],
      prayerRequests: [],
      comments: [],
      attendance: [],
      impactSummary: { soulsSaved: 0, baptisms: 0, totalAttendance: 0, records: [] },
    });
  }

  try {
    const isLeader = isLeadershipRole(profile?.role);
    const admin = createAdminSupabase();

    const [
      orgRes,
      scripturesRes,
      eventsRes,
      leadersRes,
      deptRes,
      wMembersRes,
      wSongsRes,
      projectsRes,
      sermonsRes,
      mediaRes,
      updatesRes,
      prayersRes,
      commentsRes,
      attendanceRes,
      impactRes,
      collectionsRes,
      expendituresRes,
    ] = await Promise.all([
      admin.from('organization_settings').select('*').eq('id', 1).maybeSingle(),
      admin.from('scriptures').select('*').order('scripture_date', { ascending: false }),
      admin.from('events').select('*').order('event_date', { ascending: false }),
      admin.from('leaders').select('*').order('hierarchy_rank', { ascending: true }),
      admin.from('departments').select('*').order('name', { ascending: true }),
      admin.from('praise_worship_members').select('*').order('full_name', { ascending: true }),
      admin.from('praise_worship_songs').select('*').order('scheduled_date', { ascending: false }),
      admin.from('projects').select('*').order('created_at', { ascending: false }),
      admin.from('sermons').select('*').order('sermon_date', { ascending: false }),
      admin.from('media_gallery').select('*').order('media_date', { ascending: false }),
      admin.from('updates').select('*').order('publish_at', { ascending: false }),
      admin.from('prayer_requests').select('*').order('created_at', { ascending: false }),
      admin.from('comments').select('*').order('created_at', { ascending: false }),
      admin.from('public_attendance_view').select('*').order('attendance_date', { ascending: false }).limit(200),
      admin.from('ministry_impact').select('id,event_id,record_type,record_date,location,count,minister_responsible,follow_up_progress,approved_for_aggregate'),
      admin.from('financial_collections').select('project_id,amount_kes,verified').eq('verified', true),
      admin.from('financial_expenditures').select('project_id,amount_kes'),
    ]);

    const rawOrg = (orgRes.data as OrganizationSettings | null) || DEFAULT_ORGANIZATION_PLACEHOLDER;

    const sanitizedOrg: OrganizationSettings = {
      ...rawOrg,
      mpesa_config: {
        ...rawOrg.mpesa_config,
        treasurer_public_payment_number:
          isLeader || rawOrg.mpesa_config?.treasurer_number_approved_public
            ? rawOrg.mpesa_config?.treasurer_public_payment_number || ''
            : '',
      },
    };

    const projects = (projectsRes.data || []).map((proj) => {
      const raised = (collectionsRes.data || [])
        .filter((c) => c.project_id === proj.id)
        .reduce((s, c) => s + Number(c.amount_kes || 0), 0);
      const spent = (expendituresRes.data || [])
        .filter((e) => e.project_id === proj.id)
        .reduce((s, e) => s + Number(e.amount_kes || 0), 0);
      return { ...proj, raised_kes: raised, expenditure_kes: spent };
    });

    const impactRows = (impactRes.data || []).filter((r) => isLeader || r.approved_for_aggregate);
    const soulsSaved = impactRows
      .filter((r) => r.record_type === 'salvation')
      .reduce((s, r) => s + Number(r.count || 0), 0);
    const baptisms = impactRows
      .filter((r) => r.record_type === 'baptism')
      .reduce((s, r) => s + Number(r.count || 0), 0);

    const visiblePrayers = (prayersRes.data || []).filter(
      (p) => isLeader || p.is_public_approved === true
    );

    const visibleComments = (commentsRes.data || []).filter(
      (c) => isLeader || c.status === 'approved'
    );

    const visibleUpdates = (updatesRes.data || []).filter(
      (u) => isLeader || (u.status === 'published' && new Date(u.publish_at) <= new Date())
    );

    const visibleLeaders = (leadersRes.data || []).filter((l) => isLeader || l.is_active);

    return NextResponse.json({
      supabaseConfigured: true,
      user: profile,
      organization: sanitizedOrg,
      scriptures: scripturesRes.data?.length ? scripturesRes.data : BROCHURE_FALLBACK_SCRIPTURES,
      events: eventsRes.data || [],
      leaders: visibleLeaders.length ? visibleLeaders : BROCHURE_FALLBACK_LEADERS,
      departments: deptRes.data || [],
      worshipMembers: wMembersRes.data?.length ? wMembersRes.data : BROCHURE_FALLBACK_WORSHIP_MEMBERS,
      worshipSongs: wSongsRes.data || [],
      projects,
      sermons: sermonsRes.data || [],
      media: mediaRes.data || [],
      updates: visibleUpdates,
      prayerRequests: visiblePrayers,
      comments: visibleComments,
      attendance: attendanceRes.data || [],
      impactSummary: {
        soulsSaved,
        baptisms,
        totalAttendance: (attendanceRes.data || []).filter((a) => a.status === 'Present').length,
        records: impactRows,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load portal data.' },
      { status: 500 }
    );
  }
}
