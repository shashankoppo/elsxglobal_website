import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { resolveAdminRoleFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { JOURNEYS, positionsFromFacts } from '@/lib/lifecycle/journeys';
import { loadLifecycleFacts } from '@/lib/lifecycle/load';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

/**
 * Customer lifecycle uses getUser() and the user-scoped client.
 * Each fact query is scoped to the signed-in user_id; RLS keeps rows on
 * that account. Selects load status and journey fields only.
 */
async function deskGet() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const facts = await loadLifecycleFacts(
    session,
    data.user.id,
    resolveAdminRoleFromAppMetadata(data.user)
  );
  const { data: events } = await session
    .from('account_lifecycle_events')
    .select('id, journey, stage, actor, note, created_at')
    .eq('user_id', data.user.id)
    .order('created_at', { ascending: false })
    .limit(20);

  return NextResponse.json({
    userId: data.user.id,
    email: data.user.email,
    positions: positionsFromFacts(facts),
    journeys: JOURNEYS,
    events: events || [],
  });
}

async function deskPost(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  if (body?.action !== 'request_offboard') {
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }
  const note = String(body.note || '').trim();
  if (note.length < 10 || note.length > 500) {
    return NextResponse.json({ error: 'Describe what should end, in 10 to 500 characters.' }, { status: 400 });
  }

  const { error: insertError } = await session.from('account_lifecycle_events').insert({
    user_id: data.user.id,
    journey: 'offboard',
    stage: 'offboard_requested',
    actor: 'customer',
    note,
  });
  if (insertError) {
    return NextResponse.json({ error: 'The offboard request could not be saved. Try again after the next deploy.' }, { status: 503 });
  }

  return NextResponse.json({
    ok: true,
    message: 'Request saved. Your service stays until staff terminates it. Invoices remain on the account.',
  });
}

const handlers = withDeskEvents('desk.services', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
