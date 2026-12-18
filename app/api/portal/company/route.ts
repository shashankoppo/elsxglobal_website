import { NextResponse } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const ROLES = ['operator', 'billing', 'viewer'] as const;

export async function GET() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // W1.3: own-account seats via user-scoped client (entity_id = caller)
  const { data: seats } = await session
    .from('iam_bindings')
    .select('id, user_id, role, created_at')
    .eq('entity_type', 'customer')
    .eq('entity_id', data.user.id)
    .order('created_at', { ascending: false });

  return NextResponse.json({
    accountId: data.user.id,
    seats: seats || [],
  });
}

export async function POST(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || '');
  if (!ROLES.includes(role as (typeof ROLES)[number])) {
    return NextResponse.json({ error: 'Choose operator, billing, or viewer' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'A portal email is required' }, { status: 400 });
  }

  const { withPgClient } = await import('@/lib/db/pgFallback');
  const memberId = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
      [email]
    );
    return res.rows?.[0]?.id as string | undefined;
  }).catch(() => undefined);

  if (!memberId) return NextResponse.json({ error: 'That email is not a portal user yet' }, { status: 404 });
  if (memberId === data.user.id) {
    return NextResponse.json({ error: 'You already own this account' }, { status: 400 });
  }

  const admin = createServiceClient();
  const { error: insertError } = await admin.from('iam_bindings').upsert(
    {
      user_id: memberId,
      entity_type: 'customer',
      entity_id: data.user.id,
      role,
      granted_by: data.user.id,
    },
    { onConflict: 'user_id,entity_type,entity_id,role' }
  );
  if (insertError) return NextResponse.json({ error: 'The seat could not be saved' }, { status: 503 });
  return NextResponse.json({
    ok: true,
    message: 'Seat saved. It lets that login read or operate this account. It does not create a separate bill.',
  });
}
