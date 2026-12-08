import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import {
  hasAdminPermission,
  resolveAdminRoleFromAppMetadata,
  type AdminRole,
} from '@/lib/billing/adminPrivilege';
import { JOURNEYS, positionsFromFacts, STAFF_LIFECYCLE_STAGES, type StaffLifecycleStage } from '@/lib/lifecycle/journeys';
import { loadLifecycleFacts } from '@/lib/lifecycle/load';

export const dynamic = 'force-dynamic';

function canRecord(role: AdminRole, stage: StaffLifecycleStage): boolean {
  if (role === 'master') return true;
  if (role === 'readonly_admin' || role === 'none') return false;
  if (stage === 'support_handoff') {
    return hasAdminPermission(role, 'admin.tickets.write') || hasAdminPermission(role, 'admin.users.write');
  }
  if (stage === 'offboard_confirmed') {
    return hasAdminPermission(role, 'admin.tickets.write')
      || hasAdminPermission(role, 'admin.users.write')
      || hasAdminPermission(role, 'admin.services.write');
  }
  return hasAdminPermission(role, 'admin.users.write') || hasAdminPermission(role, 'admin.services.write');
}

async function resolveSubject(admin: ReturnType<typeof createServiceClient>, query: string) {
  const q = query.trim();
  if (/^[0-9a-f-]{36}$/i.test(q)) {
    const { data, error } = await admin.auth.admin.getUserById(q);
    if (error || !data.user) return null;
    return { id: data.user.id, email: data.user.email || '' };
  }
  const email = q.toLowerCase();
  for (let page = 1; page <= 5; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) return null;
    const hit = data.users.find((user) => (user.email || '').toLowerCase() === email);
    if (hit) return { id: hit.id, email: hit.email || '' };
    if (data.users.length < 200) return null;
  }
  return null;
}

export async function GET(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const role = resolveAdminRoleFromAppMetadata(data.user);
  if (!hasAdminPermission(role, 'admin.users.read') && !hasAdminPermission(role, 'admin.read')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const query = new URL(request.url).searchParams.get('q') || '';
  if (!query.trim()) return NextResponse.json({ error: 'Enter an email or user id.' }, { status: 400 });

  let admin: ReturnType<typeof createServiceClient>;
  try {
    admin = createServiceClient();
  } catch {
    return NextResponse.json({ error: 'Account lookup is unavailable.' }, { status: 503 });
  }

  const subject = await resolveSubject(admin, query);
  if (!subject) return NextResponse.json({ error: 'No account matches that email or id.' }, { status: 404 });

  const facts = await loadLifecycleFacts(admin, subject.id, null);
  const { data: events } = await admin
    .from('account_lifecycle_events')
    .select('id, journey, stage, actor, note, created_at')
    .eq('user_id', subject.id)
    .order('created_at', { ascending: false })
    .limit(20);

  return NextResponse.json({
    userId: subject.id,
    email: subject.email,
    positions: positionsFromFacts(facts),
    journeys: JOURNEYS,
    events: events || [],
    canRecord: {
      support_handoff: canRecord(role, 'support_handoff'),
      offboard_confirmed: canRecord(role, 'offboard_confirmed'),
      offboard_closed: canRecord(role, 'offboard_closed'),
    },
  });
}

export async function POST(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const role = resolveAdminRoleFromAppMetadata(data.user);

  const body = await request.json().catch(() => ({}));
  const stage = String(body.stage || '') as StaffLifecycleStage;
  const userId = String(body.userId || '').trim();
  const note = String(body.note || '').trim();
  if (!STAFF_LIFECYCLE_STAGES.includes(stage) || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json({ error: 'Choose a lifecycle note and a user id.' }, { status: 400 });
  }
  if (!canRecord(role, stage)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (note.length < 8 || note.length > 500) {
    return NextResponse.json({ error: 'Write a note of 8 to 500 characters.' }, { status: 400 });
  }

  let admin: ReturnType<typeof createServiceClient>;
  try {
    admin = createServiceClient();
  } catch {
    return NextResponse.json({ error: 'The note could not be saved.' }, { status: 503 });
  }

  const journey = stage === 'support_handoff' ? 'support' : 'offboard';
  const { error: insertError } = await admin.from('account_lifecycle_events').insert({
    user_id: userId,
    journey,
    stage,
    actor: 'staff',
    note,
  });
  if (insertError) return NextResponse.json({ error: 'The note could not be saved.' }, { status: 503 });
  return NextResponse.json({
    ok: true,
    message: stage === 'offboard_closed'
      ? 'Offboarding marked closed. Terminate the service separately if it is still active.'
      : 'Note saved. No service was changed.',
  });
}
