import { NextResponse } from 'next/server';
import { getConfiguredSocialProviders } from '@/lib/oauth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const socialProviders = getConfiguredSocialProviders();
  return NextResponse.json({
    emailPasswordEnabled: true,
    socialProviders,
  });
}
