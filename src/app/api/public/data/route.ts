import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import {
  QUICK_PIN_COOKIE,
  SESSION_COOKIE,
  getSessionUserProfile,
  signQuickPinToken,
  signSessionToken,
  verifyQuickPinToken,
  verifySessionToken,
} from '@/lib/auth-server';
import { isCloudinaryConfigured } from '@/lib/cloudinary';
import { buildRecentFallbackFeed, getDailyPlanForDate, getNairobiToday } from '@/lib/daily-cycle';
import {
  BROCHURE_FALLBACK_LEADERS,
  BROCHURE_FALLBACK_WORSHIP_MEMBERS,
  DEFAULT_ORGANIZATION_PLACEHOLDER,
} from '@/lib/defaults';
import { isFinanceOfficer, isLeadershipRole } from '@/lib/permissions';
import type { OrganizationSettings, ScriptureItem, SermonItem } from '@/lib/types';

async function attachRollingSessionCookie(response: NextResponse, request: Request, hasProfile: boolean) {
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (!hasProfile) return response;

  try {
    const cookieStore = await cookies();
    const isHttps =
      request.url.startsWith('https://') ||
      request.headers.get('x-forwarded-proto') === 'https';
    const thirtyDaysSec = 30 * 24 * 60 * 60;
    const expiresAt = Date.now() + thirtyDaysSec * 1000;

    const sessionToken = cookieStore.get(SESSION_COOKIE)?.value;
    const verified = verifySessionToken(sessionToken);
    if (verified?.userId) {
      response.cookies.set(SESSION_COOKIE, signSessionToken(verified.userId, expiresAt), {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: thirtyDaysSec,
        expires: new Date(expiresAt),
      });
      return response;
    }

    const pinToken = cookieStore.get(QUICK_PIN_COOKIE)?.value;
    if (verifyQuickPinToken(pinToken)) {
      response.cookies.set(QUICK_PIN_COOKIE, signQuickPinToken(expiresAt), {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: thirtyDaysSec,
        expires: new Date(expiresAt),
      });
    }
  } catch {
    // Non-blocking cookie renewal
  }
  return response;
}

export async function GET(request: Request) {
  const profile = await getSessionUserProfile();
  const todayNairobi = getNairobiToday();
  const cloudinaryConfigured = isCloudinaryConfigured();

  if (!isDatabaseConfigured()) {
    const fallbackFeed = buildRecentFallbackFeed(todayNairobi, 14);
    const res = NextResponse.json({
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
    return attachRollingSessionCookie(res, request, Boolean(profile));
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
      dbQuery<{ id: string; visibility?: string } & Record<string, unknown>>(
        `select id, name, description, location, objectives, project_leader, start_date, expected_completion_date, photos, videos, progress_reports, status, coalesce(visibility, 'published') as visibility${canSeeFinance ? ', budget_kes' : ''}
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
        visibility?: string;
      } & Record<string, unknown>>(
        `select id, event_id, record_type, title, description, category, photos, record_date, location, count, minister_responsible, follow_up_progress, approved_for_aggregate, coalesce(visibility, case when approved_for_aggregate then 'published' else 'leaders_only' end) as visibility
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
    const sectionVis = {
      ...DEFAULT_ORGANIZATION_PLACEHOLDER.section_visibility,
      ...(rawOrg.section_visibility || {}),
    };
    const canViewSection = (key: keyof typeof sectionVis): boolean => {
      if (isLeader) return true;
      const mode = sectionVis[key] || 'published';
      if (mode === 'unpublished') return false;
      if (mode === 'leaders_only') return isLeader;
      if (mode === 'members_only') return Boolean(profile);
      return true;
    };
    const isItemPublic = (item: { visibility?: string }): boolean =>
      isLeader || (item.visibility || 'published') === 'published';

    const sanitizedOrg: OrganizationSettings = {
      ...rawOrg,
      section_visibility: sectionVis,
      mpesa_config: {
        ...rawOrg.mpesa_config,
        treasurer_public_payment_number:
          isLeader || rawOrg.mpesa_config?.treasurer_number_approved_public
            ? rawOrg.mpesa_config?.treasurer_public_payment_number || ''
            : '',
      },
    };

    const projects = canViewSection('projects')
      ? projectRows
          .filter((proj) => isItemPublic(proj))
          .map((proj) => {
            if (!canSeeFinance) return proj;
            const raised = collectionRows
              .filter((c) => c.project_id === proj.id)
              .reduce((s, c) => s + Number(c.amount_kes || 0), 0);
            const spent = expenditureRows
              .filter((e) => e.project_id === proj.id)
              .reduce((s, e) => s + Number(e.amount_kes || 0), 0);
            return { ...proj, raised_kes: raised, expenditure_kes: spent };
          })
      : [];

    const impactRows = canViewSection('impact')
      ? impactRowsRaw.filter((r) => isLeader || ((r.visibility || (r.approved_for_aggregate ? 'published' : 'leaders_only')) === 'published'))
      : [];
    const soulsSaved = impactRows
      .filter((r) => r.record_type === 'salvation')
      .reduce((s, r) => s + Number(r.count || 0), 0);
    const baptisms = impactRows
      .filter((r) => r.record_type === 'baptism')
      .reduce((s, r) => s + Number(r.count || 0), 0);

    const visiblePrayers = canViewSection('scriptures')
      ? prayerRows.filter((p) => isLeader || p.is_public_approved === true)
      : [];
    const visibleComments = commentRows.filter((c) => isLeader || c.status === 'approved');
    const visibleUpdates = canViewSection('updates')
      ? updateRows.filter((u) => isLeader || (u.status === 'published' && new Date(u.publish_at) <= new Date()))
      : [];
    const visibleLeaders = canViewSection('leaders')
      ? leaderRows.filter((l) => isLeader || l.is_active)
      : [];
    const visibleEvents = canViewSection('events')
      ? (eventRows as Array<{ visibility?: string } & Record<string, unknown>>).filter((ev) => isItemPublic(ev))
      : [];

    const todayPlan = getDailyPlanForDate(todayNairobi);
    const visibleScriptureRows = canViewSection('scriptures')
      ? scriptureRows.filter((s) => isItemPublic(s as { visibility?: string }))
      : [];
    const hasTodayScripture = visibleScriptureRows.some((s) => s.scripture_date === todayNairobi);
    const resolvedScriptures = canViewSection('scriptures')
      ? hasTodayScripture
        ? visibleScriptureRows
        : [todayPlan.scripture, ...visibleScriptureRows]
      : [];

    const visibleSermonRows = canViewSection('sermons')
      ? sermonRows.filter((s) => isItemPublic(s as { visibility?: string }))
      : [];
    const hasTodaySermon = visibleSermonRows.some((s) => s.sermon_date === todayNairobi);
    const resolvedSermons = canViewSection('sermons')
      ? hasTodaySermon
        ? visibleSermonRows
        : [todayPlan.sermon, ...visibleSermonRows]
      : [];

    const visibleAlbums = canViewSection('media')
      ? isLeader
        ? (albumRows as Array<{ id: string; is_published?: boolean; visibility?: string } & Record<string, unknown>>)
        : (albumRows as Array<{ id: string; is_published?: boolean; visibility?: string } & Record<string, unknown>>).filter(
            (a) => {
              const vis = a.visibility || (a.is_published ? 'published' : 'unpublished');
              if (vis === 'unpublished' || vis === 'leaders_only' || a.is_published !== true) return false;
              if (vis === 'members_only' && !profile) return false;
              return true;
            }
          )
      : [];
    const publishedAlbumIds = new Set(visibleAlbums.map((a) => a.id));

    const visibleMedia = canViewSection('media')
      ? isLeader
        ? mediaRows
        : (
            mediaRows as Array<{
              media_type?: string;
              is_published?: boolean;
              visibility?: string;
              album_id?: string | null;
            } & Record<string, unknown>>
          ).filter((m) => {
            const vis = m.visibility || (m.is_published ? 'published' : 'unpublished');
            if (vis === 'unpublished' || vis === 'leaders_only' || m.is_published !== true) return false;
            if (vis === 'members_only' && !profile) return false;
            if (m.album_id && !publishedAlbumIds.has(m.album_id)) return false;
            return true;
          })
      : [];

    const res = NextResponse.json({
      dbConfigured: true,
      cloudinaryConfigured,
      user: profile,
      organization: sanitizedOrg,
      scriptures: resolvedScriptures,
      events: visibleEvents,
      leaders: canViewSection('leaders')
        ? visibleLeaders.length
          ? visibleLeaders
          : BROCHURE_FALLBACK_LEADERS
        : [],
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
    return attachRollingSessionCookie(res, request, Boolean(profile));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load portal data.' },
      { status: 500 }
    );
  }
}
