import { NextResponse } from 'next/server';
import { QUICK_PIN_COOKIE, SESSION_COOKIE } from '@/lib/auth-server';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(QUICK_PIN_COOKIE);
  return response;
}
