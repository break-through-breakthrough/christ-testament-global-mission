import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import {
  QUICK_PIN_COOKIE,
  SESSION_COOKIE,
  getManagerPinHash,
  signQuickPinToken,
  writeAuditLog,
} from '@/lib/auth-server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const pin = String(body.pin || '').trim();
    if (!pin || pin.length < 4) {
      return NextResponse.json({ error: 'Enter a valid Manager Quick PIN.' }, { status: 400 });
    }

    const hash = await getManagerPinHash();
    const valid = await bcrypt.compare(pin, hash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid Manager Portal Quick PIN.' }, { status: 403 });
    }

    const expiresAt = Date.now() + 8 * 60 * 60 * 1000; // 8 hours
    const token = signQuickPinToken(expiresAt);

    await writeAuditLog({
      action: 'MANAGER_QUICK_PIN_UNLOCK',
      targetTable: 'security_settings',
      targetId: '1',
      details: { method: 'quick_pin' },
    });

    const res = NextResponse.json({ ok: true });
    // Keep Manager Quick PIN session cleanly separate from ordinary member cookies
    res.cookies.delete(SESSION_COOKIE);
    res.cookies.set(QUICK_PIN_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 8 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Unable to verify Quick PIN.' }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(QUICK_PIN_COOKIE);
  return res;
}
