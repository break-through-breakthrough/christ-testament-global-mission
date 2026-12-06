import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, requirePermission, writeAuditLog } from '@/lib/auth-server';
import { generateThreeYearSchedule, getDailyPlanForDate, getNairobiToday } from '@/lib/daily-cycle';
import { sendMinistryNotification } from '@/lib/push';

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Neon database is not configured yet. Add DATABASE_URL in Vercel and redeploy.' },
      { status: 503 }
    );
  }

  const auth = await requirePermission('scriptures.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || 'seed_3year');
  const today = getNairobiToday();
  const actorUuid = getActorUuid(auth.profile);

  if (action === 'repost_today') {
    const [todayScripture, todaySermon] = await Promise.all([
      dbQueryOne<{
        bible_book: string;
        chapter_verse: string;
        scripture_text: string;
        translation: string;
        copyright_notice: string | null;
        reflection: string | null;
      }>(`select * from public.scriptures where scripture_date = $1 limit 1`, [today]),
      dbQueryOne<{
        title: string;
        preacher: string;
        bible_reference: string | null;
        description: string | null;
        sermon_notes: string | null;
        category: string;
      }>(`select * from public.sermons where sermon_date = $1 limit 1`, [today]),
    ]);

    const fallback = getDailyPlanForDate(today);
    const sc = todayScripture || fallback.scripture;
    const sr = todaySermon || fallback.sermon;

    if (!todayScripture) {
      await dbQuery(
        `insert into public.scriptures
           (bible_book, chapter_verse, scripture_text, translation, copyright_notice, scripture_date, reflection, is_scheduled, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,true,$8)`,
        [
          sc.bible_book,
          sc.chapter_verse,
          sc.scripture_text,
          sc.translation,
          sc.copyright_notice || 'Public Domain (KJV)',
          today,
          sc.reflection || '',
          actorUuid,
        ]
      );
    }

    if (!todaySermon) {
      await dbQuery(
        `insert into public.sermons
           (title, preacher, sermon_date, bible_reference, description, sermon_notes, category, created_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          sr.title,
          sr.preacher,
          today,
          sr.bible_reference || `${sc.bible_book} ${sc.chapter_verse}`,
          sr.description || '',
          sr.sermon_notes || '',
          sr.category || 'Morning Word',
          actorUuid,
        ]
      );
    }

    const headline = `Morning Word (${today}): ${sc.bible_book} ${sc.chapter_verse}`;
    const existingUpdate = await dbQueryOne<{ id: string }>(
      `select id from public.updates where title = $1 limit 1`,
      [headline]
    );

    if (!existingUpdate) {
      await dbQuery(
        `insert into public.updates (title, category, body, status, publish_at, author_name, created_by)
         values ($1, 'Important notice', $2, 'published', now(), $3, $4)`,
        [
          headline,
          `"${sc.scripture_text}" — Morning Sermon: ${sr.title} (${sr.preacher}). ${sr.description || ''}`,
          auth.profile.full_name,
          actorUuid,
        ]
      );
    }

    await sendMinistryNotification({
      title: `Morning Devotion: ${sc.bible_book} ${sc.chapter_verse}`,
      body: `"${sc.scripture_text.slice(0, 130)}..." — ${sr.title} (${sr.preacher})`,
      category: 'devotions',
      targetUrl: '/scriptures',
      audience: 'all',
      senderId: actorUuid,
      senderName: auth.profile.full_name,
      dedupeKey: `morning-word-${today}`,
    }).catch(() => undefined);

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

  const startDate = String(body.startDate || today).trim();
  const totalDays = Math.min(1096, Math.max(30, Number(body.days || 1095)));
  const schedule = generateThreeYearSchedule(startDate, totalDays);

  const [existingSc, existingSr] = await Promise.all([
    dbQuery<{ scripture_date: string }>(
      `select scripture_date from public.scriptures where scripture_date >= $1`,
      [startDate]
    ),
    dbQuery<{ sermon_date: string }>(
      `select sermon_date from public.sermons where sermon_date >= $1`,
      [startDate]
    ),
  ]);

  const existingScDates = new Set(existingSc.map((r) => r.scripture_date));
  const existingSrDates = new Set(existingSr.map((r) => r.sermon_date));

  const newScriptures = schedule.scriptures.filter((s) => !existingScDates.has(s.scripture_date));
  const newSermons = schedule.sermons.filter((s) => !existingSrDates.has(s.sermon_date));

  // Batch insert 100 rows at a time
  for (let i = 0; i < newScriptures.length; i += 100) {
    const chunk = newScriptures.slice(i, i + 100);
    const params: unknown[] = [];
    const valuesSql = chunk
      .map((s) => {
        const base = params.length;
        params.push(
          s.bible_book,
          s.chapter_verse,
          s.scripture_text,
          s.translation,
          s.copyright_notice,
          s.scripture_date,
          s.reflection,
          actorUuid
        );
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},true,$${base + 8})`;
      })
      .join(', ');

    await dbQuery(
      `insert into public.scriptures
         (bible_book, chapter_verse, scripture_text, translation, copyright_notice, scripture_date, reflection, is_scheduled, created_by)
       values ${valuesSql}`,
      params
    );
  }

  for (let i = 0; i < newSermons.length; i += 100) {
    const chunk = newSermons.slice(i, i + 100);
    const params: unknown[] = [];
    const valuesSql = chunk
      .map((s) => {
        const base = params.length;
        params.push(
          s.title,
          s.preacher,
          s.sermon_date,
          s.bible_reference,
          s.description,
          s.sermon_notes,
          s.category,
          actorUuid
        );
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8})`;
      })
      .join(', ');

    await dbQuery(
      `insert into public.sermons
         (title, preacher, sermon_date, bible_reference, description, sermon_notes, category, created_by)
       values ${valuesSql}`,
      params
    );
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
