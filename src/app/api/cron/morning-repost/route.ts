import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getDailyPlanForDate, getNairobiToday } from '@/lib/daily-cycle';

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ ok: false, reason: 'Supabase not configured' }, { status: 200 });
  }

  const today = getNairobiToday();
  const admin = createAdminSupabase();
  const fallback = getDailyPlanForDate(today);

  const [{ data: dbSc }, { data: dbSr }] = await Promise.all([
    admin.from('scriptures').select('*').eq('scripture_date', today).limit(1).maybeSingle(),
    admin.from('sermons').select('*').eq('sermon_date', today).limit(1).maybeSingle(),
  ]);

  const sc = dbSc || fallback.scripture;
  const sr = dbSr || fallback.sermon;

  if (!dbSc) {
    await admin.from('scriptures').insert({
      bible_book: sc.bible_book,
      chapter_verse: sc.chapter_verse,
      scripture_text: sc.scripture_text,
      translation: sc.translation,
      copyright_notice: sc.copyright_notice || 'Public Domain (KJV)',
      scripture_date: today,
      reflection: sc.reflection || '',
      is_scheduled: true,
    });
  }

  if (!dbSr) {
    await admin.from('sermons').insert({
      title: sr.title,
      preacher: sr.preacher,
      sermon_date: today,
      bible_reference: sr.bible_reference || `${sc.bible_book} ${sc.chapter_verse}`,
      description: sr.description || '',
      sermon_notes: sr.sermon_notes || '',
      category: sr.category || 'Morning Word',
    });
  }

  const headline = `Morning Word (${today}): ${sc.bible_book} ${sc.chapter_verse}`;
  const { data: existingUpdate } = await admin
    .from('updates')
    .select('id')
    .eq('title', headline)
    .limit(1)
    .maybeSingle();

  let updatePosted = false;
  if (!existingUpdate) {
    const { error } = await admin.from('updates').insert({
      title: headline,
      category: 'Important notice',
      body: `"${sc.scripture_text}" — Morning Sermon: ${sr.title} (${sr.preacher}). ${sr.description || ''}`,
      status: 'published',
      publish_at: new Date().toISOString(),
      author_name: 'CTGM Morning Devotional Auto-Repost',
    });
    updatePosted = !error;
  }

  return NextResponse.json({
    ok: true,
    date: today,
    scripture: `${sc.bible_book} ${sc.chapter_verse}`,
    sermon: sr.title,
    updatePosted,
  });
}
