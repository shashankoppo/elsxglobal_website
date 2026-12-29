import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Process liveness for the container orchestrator. Dependencies are reported by /api/health. */
export function GET() {
  return NextResponse.json({ status: 'alive' }, { headers: { 'Cache-Control': 'no-store' } });
}

export function HEAD() {
  return new Response(null, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
