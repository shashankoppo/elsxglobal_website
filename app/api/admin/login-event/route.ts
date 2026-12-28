export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { pgInsertRow } from '@/lib/db/pgFallback';

export async function POST(request: Request) {
  let body: { email?: string; success?: boolean } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const email = String(body.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'Email is required' }, { status: 400 });
  }
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
  try {
    await pgInsertRow('staff_login_events', {
      email,
      success: body.success === true,
      ip: ip || null,
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
