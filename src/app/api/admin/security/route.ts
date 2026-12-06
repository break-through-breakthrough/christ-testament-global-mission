import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery, dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getManagerPinHash, requirePermission, saveManagerPinHash, writeAuditLog } from '@/lib/auth-server';

export async function GET() {
  const auth = await requirePermission('security.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      configured: true,
      quickPinConfigured: true,
      updated_at: null,
    });
  }

  const data = await dbQueryOne<{ updated_at: string | null; updated_by: string | null; manager_pin_hash: string | null }>(
    `select updated_at, updated_by, manager_pin_hash from public.security_settings where id = 1`
  );

  return NextResponse.json({
    configured: Boolean(data) || Boolean(process.env.INITIAL_LEADERSHIP_AUTH_CODE),
    quickPinConfigured: Boolean(data?.manager_pin_hash) || true,
    updated_at: data?.updated_at || null,
  });
}

export async function PUT(request: Request) {
  const auth = await requirePermission('security.manage');
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.profile.id === 'manager-quick-pin') {
    return NextResponse.json(
      { error: 'Manager Quick PIN sessions cannot modify security credentials.' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const action = (body.action || 'change_code') as 'change_code' | 'change_pin';
  const currentPassword = String(body.currentPassword || '');
  const currentPin = String(body.currentPin || '');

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
    const row = await dbQueryOne<{ password_hash: string | null }>(
      `select password_hash from public.user_profiles where id = $1`,
      [auth.profile.id]
    );
    const okPass = row?.password_hash ? await bcrypt.compare(currentPassword, row.password_hash) : false;
    if (!okPass) {
      return NextResponse.json({ error: 'Administrator password verification failed.' }, { status: 403 });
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

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Configure Neon DATABASE_URL in .env.local to store Leadership Authorization Codes.' },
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
  await dbQuery(
    `insert into public.security_settings (id, leadership_code_hash, updated_by, updated_at)
     values (1, $1, $2, now())
     on conflict (id) do update set
       leadership_code_hash = excluded.leadership_code_hash,
       updated_by = excluded.updated_by,
       updated_at = now()`,
    [hash, auth.profile.id === 'manager-quick-pin' ? null : auth.profile.id]
  );

  await writeAuditLog({
    actor: auth.profile,
    action: 'LEADERSHIP_AUTH_CODE_CHANGED',
    targetTable: 'security_settings',
    targetId: '1',
  });

  return NextResponse.json({ ok: true, updated_at: new Date().toISOString() });
}
