import { NextResponse } from 'next/server';
import { QUICK_PIN_COOKIE, SESSION_COOKIE } from '@/lib/auth-server';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0, expires: new Date(0) });
  response.cookies.set(QUICK_PIN_COOKIE, '', { path: '/', maxAge: 0, expires: new Date(0) });
  return response;
}
