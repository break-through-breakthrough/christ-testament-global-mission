import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getDailyPlanForDate, getNairobiToday } from '@/lib/daily-cycle';
import { sendMinistryNotification } from '@/lib/push';

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false, reason: 'Neon database not configured' }, { status: 200 });
  }

  const today = getNairobiToday();
  const fallback = getDailyPlanForDate(today);

  const [dbSc, dbSr] = await Promise.all([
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

  const sc = dbSc || fallback.scripture;
  const sr = dbSr || fallback.sermon;

  if (!dbSc) {
    await dbQuery(
      `insert into public.scriptures
         (bible_book, chapter_verse, scripture_text, translation, copyright_notice, scripture_date, reflection, is_scheduled)
       values ($1,$2,$3,$4,$5,$6,$7,true)`,
      [
        sc.bible_book,
        sc.chapter_verse,
        sc.scripture_text,
        sc.translation,
        sc.copyright_notice || 'Public Domain (KJV)',
        today,
        sc.reflection || '',
      ]
    );
  }

  if (!dbSr) {
    await dbQuery(
      `insert into public.sermons
         (title, preacher, sermon_date, bible_reference, description, sermon_notes, category)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [
        sr.title,
        sr.preacher,
        today,
        sr.bible_reference || `${sc.bible_book} ${sc.chapter_verse}`,
        sr.description || '',
        sr.sermon_notes || '',
        sr.category || 'Morning Word',
      ]
    );
  }

  const headline = `Morning Word (${today}): ${sc.bible_book} ${sc.chapter_verse}`;
  const existingUpdate = await dbQueryOne<{ id: string }>(
    `select id from public.updates where title = $1 limit 1`,
    [headline]
  );

  let updatePosted = false;
  if (!existingUpdate) {
    await dbQuery(
      `insert into public.updates (title, category, body, status, publish_at, author_name)
       values ($1, 'Important notice', $2, 'published', now(), 'CTGM Morning Devotional Auto-Repost')`,
      [headline, `"${sc.scripture_text}" — Morning Sermon: ${sr.title} (${sr.preacher}). ${sr.description || ''}`]
    );
    updatePosted = true;
  }

  await sendMinistryNotification({
    title: `Morning Devotion: ${sc.bible_book} ${sc.chapter_verse}`,
    body: `"${sc.scripture_text.slice(0, 130)}..." — ${sr.title} (${sr.preacher})`,
    category: 'devotions',
    targetUrl: '/scriptures',
    audience: 'all',
    senderName: 'CTGM Morning Devotional',
    dedupeKey: `morning-word-${today}`,
  }).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    date: today,
    scripture: `${sc.bible_book} ${sc.chapter_verse}`,
    sermon: sr.title,
    updatePosted,
  });
}
