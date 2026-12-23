import { NextResponse } from 'next/server';
import { collectHealthSnapshot } from '@/lib/health/snapshot';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { httpStatus, body } = await collectHealthSnapshot();
  return NextResponse.json(body, { status: httpStatus });
}

export async function HEAD() {
  const res = await GET();
  return new Response(null, { status: res.status });
}
