import { NextResponse } from 'next/server';
import { collectHealthSnapshot } from '@/lib/health/snapshot';
import { payloadLeaksInternal, publicHealthBody } from '@/lib/health/public';
import { hasValidAdminSecret } from '@/lib/supabase/auth-helpers';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function publicHealth(status: string, httpStatus: number, vaultModule?: string | null) {
  const body = publicHealthBody(status, vaultModule);
  if (payloadLeaksInternal(body)) {
    return NextResponse.json({ status: 'degraded' }, { status: httpStatus, headers: NO_STORE });
  }
  return NextResponse.json(body, { status: httpStatus, headers: NO_STORE });
}

export async function GET(req: Request) {
  const { httpStatus, body } = await collectHealthSnapshot({ heal: false });
  if (hasValidAdminSecret(req)) {
    return NextResponse.json(body, { status: httpStatus, headers: NO_STORE });
  }
  return publicHealth(body.status, httpStatus, body.vaultModule);
}

export async function HEAD() {
  const { httpStatus } = await collectHealthSnapshot({ heal: false });
  return new Response(null, { status: httpStatus, headers: NO_STORE });
}
