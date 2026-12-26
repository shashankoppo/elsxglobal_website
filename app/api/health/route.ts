import { NextResponse } from 'next/server';
import { collectHealthSnapshot } from '@/lib/health/snapshot';
import { hasValidAdminSecret } from '@/lib/supabase/auth-helpers';

export const dynamic = 'force-dynamic';

function publicHealth(status: string, httpStatus: number, vaultModule?: string | null) {
  return NextResponse.json(
    {
      status: status === 'healthy' ? 'healthy' : 'degraded',
      ...(vaultModule ? { module: vaultModule } : {}),
    },
    { status: httpStatus }
  );
}

export async function GET(req: Request) {
  const { httpStatus, body } = await collectHealthSnapshot({ heal: false });
  if (hasValidAdminSecret(req)) {
    return NextResponse.json(body, { status: httpStatus });
  }
  return publicHealth(body.status, httpStatus, body.vaultModule);
}

export async function HEAD() {
  const { httpStatus } = await collectHealthSnapshot({ heal: false });
  return new Response(null, { status: httpStatus });
}
