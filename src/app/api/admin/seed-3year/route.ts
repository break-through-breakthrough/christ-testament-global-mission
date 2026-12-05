import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { generateThreeYearSchedule, getDailyPlanForDate, getNairobiToday } from '@/lib/daily-cycle';

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured yet. Add your Supabase environment variables in Vercel and redeploy.' },
      { status: 503 }
    );
  }

  const auth = await requirePermission('scriptures.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || 'seed_3year');
  const today = getNairobiToday();
  const actorUuid = getActorUuid(auth.profile);
  const admin = createAdminSupabase();

  if (action === 'repost_today') {
    const { data: todayScripture } = await admin
      .from('scriptures')
      .select('*')
      .eq('scripture_date', today)
      .limit(1)
      .maybeSingle();

    const { data: todaySermon } = await admin
      .from('sermons')
      .select('*')
      .eq('sermon_date', today)
      .limit(1)
      .maybeSingle();

    const fallback = getDailyPlanForDate(today);
    const sc = todayScripture || fallback.scripture;
    const sr = todaySermon || fallback.sermon;

    if (!todayScripture) {
      await admin.from('scriptures').insert({
        bible_book: sc.bible_book,
        chapter_verse: sc.chapter_verse,
        scripture_text: sc.scripture_text,
        translation: sc.translation,
        copyright_notice: sc.copyright_notice || 'Public Domain (KJV)',
        scripture_date: today,
        reflection: sc.reflection || '',
        is_scheduled: true,
        created_by: actorUuid,
      });
    }

    if (!todaySermon) {
      await admin.from('sermons').insert({
        title: sr.title,
        preacher: sr.preacher,
        sermon_date: today,
        bible_reference: sr.bible_reference || `${sc.bible_book} ${sc.chapter_verse}`,
        description: sr.description || '',
        sermon_notes: sr.sermon_notes || '',
        category: sr.category || 'Morning Word',
        created_by: actorUuid,
      });
    }

    const headline = `Morning Word (${today}): ${sc.bible_book} ${sc.chapter_verse}`;
    const { data: existingUpdate } = await admin
      .from('updates')
      .select('id')
      .eq('title', headline)
      .limit(1)
      .maybeSingle();

    if (!existingUpdate) {
      await admin.from('updates').insert({
        title: headline,
        category: 'Important notice',
        body: `"${sc.scripture_text}" — Morning Sermon: ${sr.title} (${sr.preacher}). ${sr.description || ''}`,
        status: 'published',
        publish_at: new Date().toISOString(),
        author_name: auth.profile.full_name,
        created_by: actorUuid,
      });
    }

    await writeAuditLog({
      actor: auth.profile,
      action: 'MORNING_WORD_REPOSTED',
      targetTable: 'updates',
      details: { date: today, scripture: `${sc.bible_book} ${sc.chapter_verse}`, sermon: sr.title },
    });

    return NextResponse.json({
      reposted: true,
      date: today,
      scripture: `${sc.bible_book} ${sc.chapter_verse}`,
      sermon: sr.title,
    });
  }

  // Seed next 3 years (1,095 consecutive days)
  const startDate = String(body.startDate || today).trim();
  const totalDays = Math.min(1096, Math.max(30, Number(body.days || 1095)));
  const schedule = generateThreeYearSchedule(startDate, totalDays);

  const [{ data: existingSc }, { data: existingSr }] = await Promise.all([
    admin.from('scriptures').select('scripture_date').gte('scripture_date', startDate).limit(1500),
    admin.from('sermons').select('sermon_date').gte('sermon_date', startDate).limit(1500),
  ]);

  const existingScDates = new Set((existingSc || []).map((r) => r.scripture_date));
  const existingSrDates = new Set((existingSr || []).map((r) => r.sermon_date));

  const newScriptures = schedule.scriptures
    .filter((s) => !existingScDates.has(s.scripture_date))
    .map((s) => ({ ...s, created_by: actorUuid }));

  const newSermons = schedule.sermons
    .filter((s) => !existingSrDates.has(s.sermon_date))
    .map((s) => ({ ...s, created_by: actorUuid }));

  for (let i = 0; i < newScriptures.length; i += 200) {
    const { error } = await admin.from('scriptures').insert(newScriptures.slice(i, i + 200));
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  for (let i = 0; i < newSermons.length; i += 200) {
    const { error } = await admin.from('sermons').insert(newSermons.slice(i, i + 200));
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await writeAuditLog({
    actor: auth.profile,
    action: 'SEED_3YEAR_SCRIPTURES_AND_SERMONS',
    targetTable: 'scriptures',
    details: {
      startDate,
      totalDays,
      scripturesInserted: newScriptures.length,
      sermonsInserted: newSermons.length,
    },
  });

  return NextResponse.json({
    startDate,
    totalDays,
    scripturesInserted: newScriptures.length,
    sermonsInserted: newSermons.length,
  });
}
