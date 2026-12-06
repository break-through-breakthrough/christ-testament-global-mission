import { NextResponse } from 'next/server';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getSessionUserProfile } from '@/lib/auth-server';

export async function GET() {
  if (!isDatabaseConfigured()) return NextResponse.json({ notes: [] });
  const profile = await getSessionUserProfile();
  if (!profile) return NextResponse.json({ notes: [] });

  const notes = await dbQuery(
    `select * from public.user_notes where user_id = $1 order by updated_at desc`,
    [profile.id === 'manager-quick-pin' ? '00000000-0000-0000-0000-000000000000' : profile.id]
  );

  return NextResponse.json({ notes });
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured yet.' }, { status: 503 });
  }

  const body = await request.json();
  const kind = String(body.kind || '');

  if (kind === 'prayer') {
    const requestText = String(body.request_text || '').trim();
    if (requestText.length < 5) {
      return NextResponse.json({ error: 'Please write your prayer request.' }, { status: 400 });
    }
    const prayer = await dbQueryOne(
      `insert into public.prayer_requests (submitter_name, category, request_text, is_public_approved, status)
       values ($1,$2,$3,$4,'received')
       returning id, category, request_date, is_public_approved, status`,
      [
        body.submitter_name ? String(body.submitter_name).trim() : null,
        String(body.category || 'General'),
        requestText,
        Boolean(body.is_public_approved),
      ]
    );
    return NextResponse.json({ prayer }, { status: 201 });
  }

  if (kind === 'comment') {
    const commentBody = String(body.body || '').trim();
    const authorName = String(body.author_name || '').trim();
    if (!authorName || commentBody.length < 2 || commentBody.length > 1200) {
      return NextResponse.json(
        { error: 'Please provide your name and a valid comment (2–1200 characters).' },
        { status: 400 }
      );
    }
    if ((commentBody.match(/https?:\/\//gi) || []).length > 1) {
      return NextResponse.json({ error: 'External links are restricted in comments.' }, { status: 400 });
    }

    const comment = await dbQueryOne(
      `insert into public.comments (target_type, target_id, parent_id, author_name, body, status)
       values ($1,$2,$3,$4,$5,'pending')
       returning *`,
      [body.target_type || 'update', String(body.target_id || 'general'), body.parent_id || null, authorName, commentBody]
    );
    return NextResponse.json({
      comment,
      message: 'Your comment has been submitted and will appear publicly once approved by moderation.',
    });
  }

  if (kind === 'report_comment') {
    const commentId = String(body.commentId || '');
    if (!commentId) return NextResponse.json({ error: 'Comment id required.' }, { status: 400 });
    await dbQuery(`update public.comments set status = 'reported' where id = $1`, [commentId]);
    return NextResponse.json({ ok: true });
  }

  if (kind === 'contact') {
    const senderName = String(body.sender_name || '').trim();
    const message = String(body.message || '').trim();
    if (!senderName || message.length < 4) {
      return NextResponse.json({ error: 'Name and message are required.' }, { status: 400 });
    }
    await dbQuery(
      `insert into public.contact_messages (sender_name, sender_email, subject, message)
       values ($1,$2,$3,$4)`,
      [
        senderName,
        body.sender_email ? String(body.sender_email).trim() : null,
        body.subject ? String(body.subject).trim() : null,
        message,
      ]
    );
    return NextResponse.json({ ok: true });
  }

  if (kind === 'note') {
    const profile = await getSessionUserProfile();
    if (!profile) return NextResponse.json({ error: 'Please sign in to save private notes.' }, { status: 401 });
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    if (!title || !content) {
      return NextResponse.json({ error: 'Note title and content are required.' }, { status: 400 });
    }
    const uid = profile.id === 'manager-quick-pin' ? '00000000-0000-0000-0000-000000000000' : profile.id;
    const note = await dbQueryOne(
      `insert into public.user_notes (user_id, title, scripture_reference, category, content, is_shared)
       values ($1,$2,$3,$4,$5,$6)
       returning *`,
      [uid, title, body.scripture_reference || null, body.category || 'Bible Study', content, Boolean(body.is_shared)]
    );
    return NextResponse.json({ note }, { status: 201 });
  }

  return NextResponse.json({ error: 'Unknown engagement action.' }, { status: 400 });
}

export async function PATCH(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
  const profile = await getSessionUserProfile();
  if (!profile) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const body = await request.json();

  if (body.kind === 'profile') {
    if (profile.id === 'manager-quick-pin') {
      return NextResponse.json({ error: 'Sign in with your personal account to update personal profile.' }, { status: 400 });
    }
    const updated = await dbQueryOne(
      `update public.user_profiles
       set full_name = $1, avatar_url = $2, notifications_enabled = $3, updated_at = now()
       where id = $4
       returning id, full_name, email, avatar_url, role, department, position_title, custom_permissions, notifications_enabled, is_active, created_at`,
      [
        body.full_name || profile.full_name,
        body.avatar_url !== undefined ? body.avatar_url : profile.avatar_url || null,
        body.notifications_enabled !== undefined ? Boolean(body.notifications_enabled) : profile.notifications_enabled,
        profile.id,
      ]
    );
    return NextResponse.json({ profile: updated });
  }

  if (body.kind === 'note' && body.id) {
    const uid = profile.id === 'manager-quick-pin' ? '00000000-0000-0000-0000-000000000000' : profile.id;
    const note = await dbQueryOne(
      `update public.user_notes
       set title = $1, scripture_reference = $2, category = $3, content = $4, is_shared = $5, updated_at = now()
       where id = $6 and user_id = $7
       returning *`,
      [body.title, body.scripture_reference, body.category, body.content, Boolean(body.is_shared), body.id, uid]
    );
    return NextResponse.json({ note });
  }

  return NextResponse.json({ error: 'Invalid update.' }, { status: 400 });
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Neon database not configured.' }, { status: 503 });
  }
  const profile = await getSessionUserProfile();
  if (!profile) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const noteId = searchParams.get('noteId');
  if (!noteId) return NextResponse.json({ error: 'noteId required.' }, { status: 400 });

  const uid = profile.id === 'manager-quick-pin' ? '00000000-0000-0000-0000-000000000000' : profile.id;
  await dbQuery(`delete from public.user_notes where id = $1 and user_id = $2`, [noteId, uid]);
  return NextResponse.json({ ok: true });
}
