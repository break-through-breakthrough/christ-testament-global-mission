import { NextResponse } from 'next/server';
import { dbQuery, isDatabaseConfigured } from '@/lib/db';
import { getActorUuid, getSessionUserProfile } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }
  const profile = await getSessionUserProfile();
  const userId = getActorUuid(profile);
  if (!profile || !userId) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const accounts = await dbQuery<{
    id: string;
    provider: string;
    provider_email: string | null;
    provider_email_verified: boolean;
    linked_at: string;
  }>(
    `select id, provider, provider_email, provider_email_verified, linked_at
     from public.connected_accounts
     where user_id = $1
     order by linked_at asc`,
    [userId]
  );

  return NextResponse.json({ accounts });
}

export async function DELETE(request: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }
  const profile = await getSessionUserProfile();
  const userId = getActorUuid(profile);
  if (!profile || !userId) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Connected account id is required.' }, { status: 400 });
  }

  await dbQuery(
    `delete from public.connected_accounts where id = $1 and user_id = $2`,
    [id, userId]
  );

  return NextResponse.json({ ok: true });
}
