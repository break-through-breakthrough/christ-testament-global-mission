import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getSessionUserProfile } from '@/lib/auth-server';
import { isCloudinaryConfigured } from '@/lib/cloudinary';
import { buildRecentFallbackFeed, getDailyPlanForDate, getNairobiToday } from '@/lib/daily-cycle';
import {
  BROCHURE_FALLBACK_LEADERS,
  BROCHURE_FALLBACK_WORSHIP_MEMBERS,
  DEFAULT_ORGANIZATION_PLACEHOLDER,
} from '@/lib/defaults';
import { isFinanceOfficer, isLeadershipRole } from '@/lib/permissions';
import type { OrganizationSettings, ScriptureItem, SermonItem } from '@/lib/types';

export async function GET() {
  const profile = await getSessionUserProfile();
  const todayNairobi = getNairobiToday();
  const cloudinaryConfigured = isCloudinaryConfigured();

  if (!isDatabaseConfigured()) {
    const fallbackFeed = buildRecentFallbackFeed(todayNairobi, 14);
    return NextResponse.json({
      dbConfigured: false,
      cloudinaryConfigured,
      user: profile,
      organization: DEFAULT_ORGANIZATION_PLACEHOLDER,
      scriptures: fallbackFeed.scriptures,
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
      sermons: fallbackFeed.sermons,
      mediaAlbums: [],
      media: [],
      updates: [],
      prayerRequests: [],
      comments: [],
      attendance: [],
      impactSummary: { soulsSaved: 0, baptisms: 0, totalAttendance: 0, records: [] },
      memberStats: { totalMembers: 0, loggedInMembers: 0 },
    });
  }

  try {
    const isLeader = isLeadershipRole(profile?.role);
    const canSeeFinance = isFinanceOfficer(profile?.role);

    const [
      rawOrgRow,
      scriptureRows,
      eventRows,
      leaderRows,
      projectRows,
      sermonRows,
      albumRows,
      mediaRows,
      updateRows,
      prayerRows,
      commentRows,
      attendanceRows,
      impactRowsRaw,
      collectionRows,
      expenditureRows,
      memberStatsRow,
    ] = await Promise.all([
      dbQueryOne<OrganizationSettings & Record<string, unknown>>(
        `select * from public.organization_settings where id = 1`
      ),
      isLeader
        ? dbQuery<ScriptureItem & Record<string, unknown>>(
            `select * from public.scriptures order by scripture_date desc limit 1200`
          )
        : dbQuery<ScriptureItem & Record<string, unknown>>(
            `select * from public.scriptures where scripture_date <= $1 order by scripture_date desc limit 120`,
            [todayNairobi]
          ),
      dbQuery(`select * from public.events order by event_date desc`),
      dbQuery<{ is_active: boolean } & Record<string, unknown>>(
        `select * from public.leaders order by hierarchy_rank asc`
      ),
      dbQuery<{ id: string } & Record<string, unknown>>(
        `select id, name, description, location, objectives, project_leader, start_date, expected_completion_date, photos, videos, progress_reports, status${canSeeFinance ? ', budget_kes' : ''}
         from public.projects order by created_at desc`
      ),
      isLeader
        ? dbQuery<SermonItem & Record<string, unknown>>(
            `select * from public.sermons order by sermon_date desc limit 1200`
          )
        : dbQuery<SermonItem & Record<string, unknown>>(
            `select * from public.sermons where sermon_date <= $1 order by sermon_date desc limit 120`,
            [todayNairobi]
          ),
      dbQuery(`select * from public.media_albums order by album_date desc, created_at desc`),
      dbQuery(`select * from public.media_gallery order by media_date desc, created_at desc`),
      dbQuery<{ status: string; publish_at: string } & Record<string, unknown>>(
        `select * from public.updates order by publish_at desc`
      ),
      dbQuery<{ is_public_approved: boolean } & Record<string, unknown>>(
        `select * from public.prayer_requests order by created_at desc`
      ),
      dbQuery<{ status: string } & Record<string, unknown>>(
        `select * from public.comments order by created_at desc`
      ),
      dbQuery<{ status: string } & Record<string, unknown>>(
        `select * from public.public_attendance_view order by attendance_date desc limit 300`
      ),
      dbQuery<{
        record_type: string;
        count: number;
        approved_for_aggregate: boolean;
      } & Record<string, unknown>>(
        `select id, event_id, record_type, record_date, location, count, minister_responsible, follow_up_progress, approved_for_aggregate
         from public.ministry_impact`
      ),
      canSeeFinance
        ? dbQuery<{ project_id: string | null; amount_kes: number }>(
            `select project_id, amount_kes from public.financial_collections where verified = true`
          )
        : Promise.resolve([]),
      canSeeFinance
        ? dbQuery<{ project_id: string | null; amount_kes: number }>(
            `select project_id, amount_kes from public.financial_expenditures`
          )
        : Promise.resolve([]),
      dbQueryOne<{ total_members: string; logged_in_members: string }>(
        `select count(*)::text as total_members,
                count(*) filter (where last_login_at is not null)::text as logged_in_members
         from public.user_profiles
         where is_active = true`
      ),
    ]);

    const rawOrg = rawOrgRow || DEFAULT_ORGANIZATION_PLACEHOLDER;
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

    const projects = projectRows.map((proj) => {
      if (!canSeeFinance) return proj;
      const raised = collectionRows
        .filter((c) => c.project_id === proj.id)
        .reduce((s, c) => s + Number(c.amount_kes || 0), 0);
      const spent = expenditureRows
        .filter((e) => e.project_id === proj.id)
        .reduce((s, e) => s + Number(e.amount_kes || 0), 0);
      return { ...proj, raised_kes: raised, expenditure_kes: spent };
    });

    const impactRows = impactRowsRaw.filter((r) => isLeader || r.approved_for_aggregate);
    const soulsSaved = impactRows
      .filter((r) => r.record_type === 'salvation')
      .reduce((s, r) => s + Number(r.count || 0), 0);
    const baptisms = impactRows
      .filter((r) => r.record_type === 'baptism')
      .reduce((s, r) => s + Number(r.count || 0), 0);

    const visiblePrayers = prayerRows.filter((p) => isLeader || p.is_public_approved === true);
    const visibleComments = commentRows.filter((c) => isLeader || c.status === 'approved');
    const visibleUpdates = updateRows.filter(
      (u) => isLeader || (u.status === 'published' && new Date(u.publish_at) <= new Date())
    );
    const visibleLeaders = leaderRows.filter((l) => isLeader || l.is_active);

    const todayPlan = getDailyPlanForDate(todayNairobi);
    const hasTodayScripture = scriptureRows.some((s) => s.scripture_date === todayNairobi);
    const resolvedScriptures = hasTodayScripture ? scriptureRows : [todayPlan.scripture, ...scriptureRows];

    const hasTodaySermon = sermonRows.some((s) => s.sermon_date === todayNairobi);
    const resolvedSermons = hasTodaySermon ? sermonRows : [todayPlan.sermon, ...sermonRows];

    const visibleAlbums = isLeader
      ? (albumRows as Array<{ id: string; is_published?: boolean } & Record<string, unknown>>)
      : (albumRows as Array<{ id: string; is_published?: boolean } & Record<string, unknown>>).filter(
          (a) => a.is_published === true
        );
    const publishedAlbumIds = new Set(visibleAlbums.map((a) => a.id));

    const visibleMedia = isLeader
      ? mediaRows
      : (
          mediaRows as Array<{
            media_type?: string;
            is_published?: boolean;
            album_id?: string | null;
          } & Record<string, unknown>>
        ).filter((m) => {
          if (m.media_type === 'video') return true;
          if (m.is_published !== true) return false;
          if (m.album_id && !publishedAlbumIds.has(m.album_id)) return false;
          return true;
        });

    return NextResponse.json({
      dbConfigured: true,
      cloudinaryConfigured,
      user: profile,
      organization: sanitizedOrg,
      scriptures: resolvedScriptures,
      events: eventRows,
      leaders: visibleLeaders.length ? visibleLeaders : BROCHURE_FALLBACK_LEADERS,
      departments: [],
      worshipMembers: [],
      worshipSongs: [],
      projects,
      sermons: resolvedSermons,
      mediaAlbums: visibleAlbums,
      media: visibleMedia,
      updates: visibleUpdates,
      prayerRequests: visiblePrayers,
      comments: visibleComments,
      attendance: attendanceRows,
      impactSummary: {
        soulsSaved,
        baptisms,
        totalAttendance: attendanceRows.filter((a) => a.status === 'Present').length,
        records: impactRows,
      },
      memberStats: {
        totalMembers: Number(memberStatsRow?.total_members || 0),
        loggedInMembers: Number(memberStatsRow?.logged_in_members || 0),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load portal data.' },
      { status: 500 }
    );
  }
}
