import { NextResponse } from 'next/server';
import { APP_NAME, APP_SHORT_NAME, APP_VERSION } from '@/lib/version';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { name: APP_NAME, shortName: APP_SHORT_NAME, version: APP_VERSION },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate' } }
  );
}
