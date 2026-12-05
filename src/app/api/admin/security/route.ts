import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { createAdminSupabase, createServerSupabase, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { getManagerPinHash, requirePermission, saveManagerPinHash, writeAuditLog } from '@/lib/auth-server';

export async function GET() {
  const auth = await requirePermission('security.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!isServerSupabaseConfigured()) {
    return NextResponse.json({
      configured: true,
      quickPinConfigured: true,
      updated_at: null,
    });
  }

  const admin = createAdminSupabase();
  const { data } = await admin
    .from('security_settings')
    .select('updated_at, updated_by, manager_pin_hash')
    .eq('id', 1)
    .maybeSingle();

  return NextResponse.json({
    configured: Boolean(data) || Boolean(process.env.INITIAL_LEADERSHIP_AUTH_CODE),
    quickPinConfigured: Boolean(data?.manager_pin_hash) || true,
    updated_at: data?.updated_at || null,
  });
}

export async function PUT(request: Request) {
  const auth = await requirePermission('security.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const action = (body.action || 'change_code') as 'change_code' | 'change_pin';
  const currentPassword = String(body.currentPassword || '');
  const currentPin = String(body.currentPin || '');

  // Verify either administrator password (when signed in via Supabase) or current Manager PIN (when in Quick PIN session)
  if (auth.profile.id === 'manager-quick-pin') {
    if (!currentPin) {
      return NextResponse.json({ error: 'Enter the current Manager Quick PIN to authorize this change.' }, { status: 400 });
    }
    const existingPinHash = await getManagerPinHash();
    const okPin = await bcrypt.compare(currentPin, existingPinHash);
    if (!okPin) {
      return NextResponse.json({ error: 'Current Manager Quick PIN verification failed.' }, { status: 403 });
    }
  } else {
    if (!currentPassword) {
      return NextResponse.json(
        { error: 'Please enter your current administrator password to authorize this change.' },
        { status: 400 }
      );
    }
    const supabase = await createServerSupabase();
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: auth.profile.email,
      password: currentPassword,
    });
    if (verifyErr) {
      return NextResponse.json(
        { error: 'Administrator password verification failed.' },
        { status: 403 }
      );
    }
  }

  if (action === 'change_pin') {
    const newPin = String(body.newPin || '').trim();
    if (!/^\d{4,10}$/.test(newPin)) {
      return NextResponse.json(
        { error: 'Manager Portal Quick PIN must be 4 to 10 digits.' },
        { status: 400 }
      );
    }
    await saveManagerPinHash(newPin, auth.profile.id === 'manager-quick-pin' ? null : auth.profile.id);
    await writeAuditLog({
      actor: auth.profile,
      action: 'MANAGER_QUICK_PIN_CHANGED',
      targetTable: 'security_settings',
      targetId: '1',
    });
    return NextResponse.json({ ok: true, updated_at: new Date().toISOString() });
  }

  // Change Leadership Authorization Code
  if (!isServerSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Configure Supabase in .env.local to store Leadership Authorization Codes in PostgreSQL.' },
      { status: 503 }
    );
  }

  const newCode = String(body.newCode || '').trim();
  if (newCode.length < 8) {
    return NextResponse.json(
      { error: 'Leadership Authorization Code must be at least 8 characters.' },
      { status: 400 }
    );
  }

  const hash = await bcrypt.hash(newCode, 12);
  const admin = createAdminSupabase();
  const { error: upsertErr } = await admin.from('security_settings').upsert({
    id: 1,
    leadership_code_hash: hash,
    updated_by: auth.profile.id === 'manager-quick-pin' ? null : auth.profile.id,
    updated_at: new Date().toISOString(),
  });

  if (upsertErr) {
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  await writeAuditLog({
    actor: auth.profile,
    action: 'LEADERSHIP_AUTH_CODE_CHANGED',
    targetTable: 'security_settings',
    targetId: '1',
    details: { changed_by: auth.profile.email },
  });

  return NextResponse.json({ ok: true, updated_at: new Date().toISOString() });
}
