export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { pgInsertRow } from '@/lib/db/pgFallback';
import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { createUserScopedClient } from '@/lib/supabase/server';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';

export async function POST(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  const limited = consumeRateLimit(`admin-login-event:${ip || 'unknown'}`, { limit: 20, windowMs: 60_000 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many login events' }, { status: 429 });
  }

  let body: { email?: string; success?: boolean } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const supabase = createUserScopedClient();
  const { data, error } = await supabase.auth.getUser();
  const sessionUser = !error && data.user ? data.user : null;
  const sessionStaff = Boolean(sessionUser && isStaffAdminFromAppMetadata(sessionUser));

  let email = String(body.email || '').trim().toLowerCase();
  let success = false;
  if (body.success === true) {
    if (!sessionStaff || !sessionUser?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    email = String(sessionUser.email).trim().toLowerCase();
    success = true;
  } else if (!email || !email.includes('@')) {
    return NextResponse.json({ error: 'Email is required' }, { status: 400 });
  }

  try {
    await pgInsertRow('staff_login_events', {
      email,
      success,
      ip: ip || null,
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
