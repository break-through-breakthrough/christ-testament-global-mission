import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { createAdminSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { isLeadershipRole } from '@/lib/permissions';
import { writeAuditLog } from '@/lib/auth-server';
import type { RoleName } from '@/lib/types';

export async function POST(request: Request) {
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and keys in .env.local.' },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const requestedRole = (body.role || 'viewer') as RoleName;
    const department = body.department ? String(body.department).trim() : null;
    const leadershipCode = String(body.leadershipCode || '').trim();

    if (!fullName || !email || password.length < 8) {
      return NextResponse.json(
        { error: 'Full name, valid email, and a password of at least 8 characters are required.' },
        { status: 400 }
      );
    }

    const admin = createAdminSupabase();
    let finalRole: RoleName = 'viewer';

    if (isLeadershipRole(requestedRole)) {
      if (!leadershipCode) {
        return NextResponse.json(
          { error: 'Leadership Authorization Code is required for leadership registration.' },
          { status: 403 }
        );
      }

      const { data: secRow } = await admin
        .from('security_settings')
        .select('leadership_code_hash')
        .eq('id', 1)
        .maybeSingle();

      let valid = false;
      if (secRow?.leadership_code_hash) {
        valid = await bcrypt.compare(leadershipCode, secRow.leadership_code_hash);
      } else if (process.env.INITIAL_LEADERSHIP_AUTH_CODE) {
        valid = leadershipCode === process.env.INITIAL_LEADERSHIP_AUTH_CODE;
        if (valid) {
          const hash = await bcrypt.hash(leadershipCode, 12);
          await admin.from('security_settings').upsert({ id: 1, leadership_code_hash: hash });
        }
      }

      if (!valid) {
        return NextResponse.json(
          { error: 'Invalid Leadership Authorization Code. Contact Senior Administration.' },
          { status: 403 }
        );
      }

      // First leadership account can become super_administrator only if no active super_administrator exists;
      // otherwise leadership self-registrations start at requested role (capped below super_administrator unless promoted).
      if (requestedRole === 'super_administrator') {
        const { count } = await admin
          .from('user_profiles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'super_administrator');
        finalRole = (count || 0) === 0 ? 'super_administrator' : 'administrator';
      } else {
        finalRole = requestedRole;
      }
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || 'Unable to register account.' },
        { status: 400 }
      );
    }

    const { error: profileErr } = await admin.from('user_profiles').insert({
      id: created.user.id,
      full_name: fullName,
      email,
      role: finalRole,
      department,
      position_title: finalRole === 'viewer' ? 'Registered Member' : 'Leadership Personnel',
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return NextResponse.json({ error: profileErr.message }, { status: 400 });
    }

    await writeAuditLog({
      action: 'USER_REGISTERED',
      targetTable: 'user_profiles',
      targetId: created.user.id,
      details: { email, role: finalRole },
    });

    return NextResponse.json({ ok: true, role: finalRole });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration error.' },
      { status: 500 }
    );
  }
}
