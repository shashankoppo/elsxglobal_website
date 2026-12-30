import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


export const dynamic = 'force-dynamic';

const ROLES = ['operator', 'billing', 'viewer'] as const;
const SEAT_SELECT = 'id, user_id, role, status, created_at';

/**
 * Company seats are customer IAM on the signed-in account (entity_id = caller).
 * GET/POST/PUT use getUser() and the user-scoped client so RLS keeps another
 * company's roster unread and unwritable. Staff privilege stays on app_metadata.
 *
 * Invitee email lookup uses a parameterized auth.users id query. GoTrue does
 * not expose email-to-id on the user JWT, and that lookup returns only the id.
 * Membership is the authenticated caller; seat writes still go through the
 * user client after getUser().
 */

type SeatRow = Record<string, unknown>;

function publicSeat(row: SeatRow, email?: string | null) {
  return {
    id: row.id,
    user_id: row.user_id,
    email: email || null,
    role: row.role,
    status: row.status || 'active',
    created_at: row.created_at ?? null,
  };
}

async function emailsForUserIds(ids: string[]): Promise<Record<string, string>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (!unique.length) return {};
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    return await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id::text AS id, email FROM auth.users WHERE id = ANY($1::uuid[])`,
        [unique]
      );
      const map: Record<string, string> = {};
      for (const row of res.rows || []) {
        if (row.id && row.email) map[String(row.id)] = String(row.email);
      }
      return map;
    });
  } catch {
    return {};
  }
}

async function requireUser() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return { ok: false as const, response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  return { ok: true as const, session, userId: data.user.id };
}

function isSeatRole(role: string): role is (typeof ROLES)[number] {
  return (ROLES as readonly string[]).includes(role);
}

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const listed = await auth.session
    .from('iam_bindings')
    .select(SEAT_SELECT)
    .eq('entity_type', 'customer')
    .eq('entity_id', auth.userId)
    .order('created_at', { ascending: false });
  const seats = listed.error
    ? (
        await auth.session
          .from('iam_bindings')
          .select('id, user_id, role, created_at')
          .eq('entity_type', 'customer')
          .eq('entity_id', auth.userId)
          .order('created_at', { ascending: false })
      ).data
    : listed.data;
  if (listed.error && !seats) {
    return NextResponse.json({ error: 'Unable to load company seats' }, { status: 500 });
  }

  const pendingListed = await auth.session
    .from('iam_bindings')
    .select(SEAT_SELECT)
    .eq('entity_type', 'customer')
    .eq('user_id', auth.userId)
    .eq('status', 'pending');
  const pendingInvites = pendingListed.error ? [] : pendingListed.data || [];

  const emails = await emailsForUserIds([
    ...(seats || []).map((row: SeatRow) => String(row.user_id || '')),
    ...pendingInvites.map((row: SeatRow) => String(row.entity_id || '')),
  ]);
  return NextResponse.json({
    accountId: auth.userId,
    seats: (seats || []).map((row: SeatRow) => publicSeat(row, emails[String(row.user_id || '')])),
    pendingInvites: pendingInvites.map((row: SeatRow) => ({
      id: row.id,
      owner_id: row.entity_id,
      owner_email: emails[String(row.entity_id || '')] || null,
      role: row.role,
      status: row.status || 'pending',
    })),
  });
}

async function deskPost(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || '');
  if (!isSeatRole(role)) {
    return NextResponse.json({ error: 'Choose operator, billing, or viewer' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'A portal email is required' }, { status: 400 });
  }

  // Privileged id lookup only. Returns the user id and no secrets.
  const { withPgClient } = await import('@/lib/db/pgFallback');
  const memberId = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
      [email]
    );
    return res.rows?.[0]?.id as string | undefined;
  }).catch(() => undefined);

  if (!memberId) return NextResponse.json({ error: 'That email is not a portal user yet' }, { status: 404 });
  if (memberId === auth.userId) {
    return NextResponse.json({ error: 'You already own this account' }, { status: 400 });
  }

  const { error: insertError } = await auth.session.from('iam_bindings').upsert(
    {
      user_id: memberId,
      entity_type: 'customer',
      entity_id: auth.userId,
      role,
      granted_by: auth.userId,
      status: 'pending',
    },
    { onConflict: 'user_id,entity_type,entity_id,role' }
  );
  if (insertError) {
    const retry = await auth.session.from('iam_bindings').upsert(
      {
        user_id: memberId,
        entity_type: 'customer',
        entity_id: auth.userId,
        role,
        granted_by: auth.userId,
      },
      { onConflict: 'user_id,entity_type,entity_id,role' }
    );
    if (retry.error) return NextResponse.json({ error: 'The seat could not be saved' }, { status: 503 });
  }
  return NextResponse.json({
    ok: true,
    message: 'Invite sent. Access starts after that login accepts the seat. It does not create a separate bill.',
  });
}

async function deskPatch(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const seatId = String(body.id || body.seat_id || '').trim();
  const decision = String(body.decision || body.status || '').trim().toLowerCase();
  if (!seatId) return NextResponse.json({ error: 'Seat id is required' }, { status: 400 });
  if (decision !== 'accept' && decision !== 'decline' && decision !== 'active' && decision !== 'declined') {
    return NextResponse.json({ error: 'Choose accept or decline' }, { status: 400 });
  }
  const status = decision === 'accept' || decision === 'active' ? 'active' : 'declined';

  const { data: seat, error } = await auth.session
    .from('iam_bindings')
    .update({ status })
    .eq('id', seatId)
    .eq('entity_type', 'customer')
    .eq('user_id', auth.userId)
    .eq('status', 'pending')
    .select(SEAT_SELECT)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'The invite could not be updated' }, { status: 503 });
  if (!seat) return NextResponse.json({ error: 'Pending invite not found' }, { status: 404 });
  return NextResponse.json({ ok: true, seat: publicSeat(seat as SeatRow) });
}

async function deskPut(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => ({}));
  const seatId = String(body.id || body.seat_id || '').trim();
  const role = String(body.role || '');
  if (!seatId) {
    return NextResponse.json({ error: 'Seat id is required' }, { status: 400 });
  }
  if (!isSeatRole(role)) {
    return NextResponse.json({ error: 'Choose operator, billing, or viewer' }, { status: 400 });
  }

  const { data: seat, error } = await auth.session
    .from('iam_bindings')
    .update({ role, granted_by: auth.userId })
    .eq('id', seatId)
    .eq('entity_type', 'customer')
    .eq('entity_id', auth.userId)
    .select(SEAT_SELECT)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'The seat could not be saved' }, { status: 503 });
  if (!seat) return NextResponse.json({ error: 'Seat not found' }, { status: 404 });
  return NextResponse.json({ ok: true, seat: publicSeat(seat as SeatRow) });
}

async function deskDelete(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const seatId = new URL(request.url).searchParams.get('id') || '';
  if (!seatId) {
    return NextResponse.json({ error: 'Seat id is required' }, { status: 400 });
  }

  const { data: seat, error } = await auth.session
    .from('iam_bindings')
    .delete()
    .eq('id', seatId)
    .eq('entity_type', 'customer')
    .eq('entity_id', auth.userId)
    .select(SEAT_SELECT)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'The seat could not be removed' }, { status: 503 });
  if (!seat) return NextResponse.json({ error: 'Seat not found' }, { status: 404 });
  return NextResponse.json({ ok: true, seat: publicSeat(seat as SeatRow) });
}

const handlers = withDeskEvents('desk.members', { POST: deskPost, PUT: deskPut, PATCH: deskPatch, DELETE: deskDelete });
export async function POST(request: Request) {
  return handlers.POST!(request);
}
export async function PUT(request: Request) {
  return handlers.PUT!(request);
}
export async function PATCH(request: Request) {
  return handlers.PATCH!(request);
}
export async function DELETE(request: Request) {
  return handlers.DELETE!(request);
}
