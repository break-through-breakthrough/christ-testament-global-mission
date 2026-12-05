import { NextResponse } from 'next/server';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getSessionUserProfile } from '@/lib/auth-server';

// Private My Notes for signed-in user
export async function GET() {
  if (!isServerSupabaseConfigured()) return NextResponse.json({ notes: [] });
  const profile = await getSessionUserProfile();
  if (!profile) return NextResponse.json({ notes: [] });

  const admin = createAdminSupabase();
  const { data } = await admin
    .from('user_notes')
    .select('*')
    .eq('user_id', profile.id)
    .order('updated_at', { ascending: false });

  return NextResponse.json({ notes: data || [] });
}

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({ error: 'Supabase not configured yet.' }, { status: 503 });
  }

  const body = await request.json();
  const kind = String(body.kind || '');
  const admin = createAdminSupabase();

  if (kind === 'prayer') {
    const requestText = String(body.request_text || '').trim();
    if (requestText.length < 5) {
      return NextResponse.json({ error: 'Please write your prayer request.' }, { status: 400 });
    }
    const { data, error } = await admin
      .from('prayer_requests')
      .insert({
        submitter_name: body.submitter_name ? String(body.submitter_name).trim() : null,
        category: String(body.category || 'General'),
        request_text: requestText,
        is_public_approved: Boolean(body.is_public_approved),
        status: 'received',
      })
      .select('id, category, request_date, is_public_approved, status')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ prayer: data }, { status: 201 });
  }

  if (kind === 'comment') {
    const commentBody = String(body.body || '').trim();
    const authorName = String(body.author_name || '').trim();
    // Basic anti-spam: reject empty, overly long, or repeated URL spam
    if (!authorName || commentBody.length < 2 || commentBody.length > 1200) {
      return NextResponse.json(
        { error: 'Please provide your name and a valid comment (2–1200 characters).' },
        { status: 400 }
      );
    }
    if ((commentBody.match(/https?:\/\//gi) || []).length > 1) {
      return NextResponse.json({ error: 'External links are restricted in comments.' }, { status: 400 });
    }

    const { data, error } = await admin
      .from('comments')
      .insert({
        target_type: body.target_type || 'update',
        target_id: String(body.target_id || 'general'),
        parent_id: body.parent_id || null,
        author_name: authorName,
        body: commentBody,
        status: 'pending', // Always moderated before appearing publicly!
      })
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({
      comment: data,
      message: 'Your comment has been submitted and will appear publicly once approved by moderation.',
    });
  }

  if (kind === 'report_comment') {
    const commentId = String(body.commentId || '');
    if (!commentId) return NextResponse.json({ error: 'Comment id required.' }, { status: 400 });
    await admin.from('comments').update({ status: 'reported' }).eq('id', commentId);
    return NextResponse.json({ ok: true });
  }

  if (kind === 'contact') {
    const senderName = String(body.sender_name || '').trim();
    const message = String(body.message || '').trim();
    if (!senderName || message.length < 4) {
      return NextResponse.json({ error: 'Name and message are required.' }, { status: 400 });
    }
    const { error } = await admin.from('contact_messages').insert({
      sender_name: senderName,
      sender_email: body.sender_email ? String(body.sender_email).trim() : null,
      subject: body.subject ? String(body.subject).trim() : null,
      message,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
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
    const { data, error } = await admin
      .from('user_notes')
      .insert({
        user_id: profile.id,
        title,
        scripture_reference: body.scripture_reference || null,
        category: body.category || 'Bible Study',
        content,
        is_shared: Boolean(body.is_shared),
      })
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ note: data }, { status: 201 });
  }

  return NextResponse.json({ error: 'Unknown engagement action.' }, { status: 400 });
}

export async function PATCH(request: Request) {
  const profile = await getSessionUserProfile();
  if (!profile) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const body = await request.json();
  const admin = createAdminSupabase();

  if (body.kind === 'profile') {
    const { data, error } = await admin
      .from('user_profiles')
      .update({
        full_name: body.full_name || profile.full_name,
        avatar_url: body.avatar_url !== undefined ? body.avatar_url : profile.avatar_url,
        notifications_enabled:
          body.notifications_enabled !== undefined
            ? Boolean(body.notifications_enabled)
            : profile.notifications_enabled,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ profile: data });
  }

  if (body.kind === 'note' && body.id) {
    const { data, error } = await admin
      .from('user_notes')
      .update({
        title: body.title,
        scripture_reference: body.scripture_reference,
        category: body.category,
        content: body.content,
        is_shared: Boolean(body.is_shared),
        updated_at: new Date().toISOString(),
      })
      .eq('id', body.id)
      .eq('user_id', profile.id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ note: data });
  }

  return NextResponse.json({ error: 'Invalid update.' }, { status: 400 });
}

export async function DELETE(request: Request) {
  const profile = await getSessionUserProfile();
  if (!profile) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const noteId = searchParams.get('noteId');
  if (!noteId) return NextResponse.json({ error: 'noteId required.' }, { status: 400 });

  const admin = createAdminSupabase();
  const { error } = await admin
    .from('user_notes')
    .delete()
    .eq('id', noteId)
    .eq('user_id', profile.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
