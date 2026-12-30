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
    if (!error && data.user) return { id: data.user.id, email: data.user.email || '' };
    try {
      const { withPgClient } = await import('@/lib/db/pgFallback');
      const row = await withPgClient(async (client) => {
        const res = await client.query(
          `SELECT id::text AS id, email FROM auth.users WHERE id = $1::uuid LIMIT 1`,
          [q]
        );
        return res.rows?.[0] || null;
      });
      if (row) return { id: String(row.id), email: String(row.email || '') };
    } catch {
      /* fall through */
    }
    return null;
  }

  const email = q.toLowerCase();
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const row = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id::text AS id, email FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
        [email]
      );
      return res.rows?.[0] || null;
    });
    if (row) return { id: String(row.id), email: String(row.email || '') };
  } catch {
    /* fall through to GoTrue pagination */
  }

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) return null;
    const hit = data.users.find((user) => (user.email || '').toLowerCase() === email);
    if (hit) return { id: hit.id, email: hit.email || '' };
    if (data.users.length < 200) return null;
  }
  return null;
}

async function listRecentDirectory(admin: ReturnType<typeof createServiceClient>) {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    return await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT u.id::text AS id, u.email, u.created_at, u.last_sign_in_at,
                (SELECT count(*)::int FROM public.hosting_orders o WHERE o.user_id = u.id) AS orders,
                (SELECT count(*)::int FROM public.hosting_services s WHERE s.user_id = u.id AND s.status = 'active') AS active_services
         FROM auth.users u
         ORDER BY u.created_at DESC NULLS LAST
         LIMIT 200`
      );
      return (res.rows || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        email: String(r.email || ''),
        created_at: r.created_at ? String(r.created_at) : null,
        last_sign_in_at: r.last_sign_in_at ? String(r.last_sign_in_at) : null,
        orders: Number(r.orders) || 0,
        active_services: Number(r.active_services) || 0,
      }));
    });
  } catch {
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    return (data?.users || []).map((u) => ({
      id: u.id,
      email: u.email || '',
      created_at: u.created_at || null,
      last_sign_in_at: u.last_sign_in_at || null,
      orders: 0,
      active_services: 0,
    }));
  }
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

  let admin: ReturnType<typeof createServiceClient>;
  try {
    admin = createServiceClient();
  } catch {
    return NextResponse.json({ error: 'Account lookup is unavailable.' }, { status: 503 });
  }

  if (!query.trim()) {
    const directory = await listRecentDirectory(admin);
    return NextResponse.json({
      directory,
      journeys: JOURNEYS,
      message: 'Pick a recent account or look up by email / user id.',
    });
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
