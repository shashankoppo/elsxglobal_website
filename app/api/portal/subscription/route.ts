export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { setSubscriptionAutoRenew } from '@/lib/billing/subscriptionLifecycle';
import { listBillingOwnerIds } from '@/lib/portal/serviceAccess';
import { withDeskEvents } from '@/lib/bus/wrapDesk';


/**
 * Signed-in subscription reads and renewal toggles use getUser() and the
 * user-scoped client. Queries always filter to the caller's user_id; RLS
 * keeps rows on that account. Another user's subscription id returns 404.
 */
const SUBSCRIPTION_SELECT =
  'id,plan_name,billing_cycle,status,current_period_end,amount,amount_paise,currency,auto_renew,service_id,created_at,updated_at';

type SubscriptionRow = Record<string, unknown>;

function publicSubscription(row: SubscriptionRow) {
  return {
    id: row.id,
    plan_name: row.plan_name,
    billing_cycle: row.billing_cycle,
    status: row.status,
    current_period_end: row.current_period_end,
    amount: row.amount,
    amount_paise: row.amount_paise ?? null,
    currency: row.currency,
    auto_renew: row.auto_renew,
    service_id: row.service_id ?? null,
    created_at: row.created_at ?? null,
    updated_at: row.updated_at ?? null,
  };
}

async function deskGet(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = data.user.id;
  const ownerIds = await listBillingOwnerIds(session, userId);
  const subscriptionId = new URL(request.url).searchParams.get('subscriptionId')?.trim() || '';

  if (subscriptionId) {
    const { data: sub } = await session
      .from('hosting_subscriptions')
      .select(SUBSCRIPTION_SELECT)
      .eq('id', subscriptionId)
      .in('user_id', ownerIds)
      .maybeSingle();
    if (!sub) return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
    return NextResponse.json({ data: { subscription: publicSubscription(sub) }, error: null });
  }

  const { data: rows, error: listError } = await session
    .from('hosting_subscriptions')
    .select(SUBSCRIPTION_SELECT)
    .in('user_id', ownerIds)
    .order('created_at', { ascending: false })
    .limit(200);
  if (listError) {
    return NextResponse.json({ error: 'Unable to load subscriptions' }, { status: 500 });
  }
  return NextResponse.json({
    data: { subscriptions: (rows || []).map((row: SubscriptionRow) => publicSubscription(row)) },
    error: null,
  });
}

async function deskPost(request: Request) {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { subscriptionId?: string; autoRenew?: boolean } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const subscriptionId = String(body.subscriptionId || '');
  if (!subscriptionId) return NextResponse.json({ error: 'subscriptionId required' }, { status: 400 });

  const ownerIds = await listBillingOwnerIds(session, data.user.id);
  const { data: sub } = await session
    .from('hosting_subscriptions')
    .select('id,auto_renew,user_id')
    .eq('id', subscriptionId)
    .in('user_id', ownerIds)
    .maybeSingle();
  if (!sub) return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
  if (String(sub.user_id) !== data.user.id) {
    const grants = await import('@/lib/portal/serviceAccess').then((mod) => mod.listCompanySeatGrants(session, data.user.id));
    const seat = grants.find((row) => row.ownerId === String(sub.user_id));
    if (!seat || seat.role !== 'billing') {
      return NextResponse.json({ error: 'Only the owner or a billing seat can change renewal' }, { status: 403 });
    }
  }

  try {
    await setSubscriptionAutoRenew(session, subscriptionId, body.autoRenew !== false, String(sub.user_id));
  } catch {
    return NextResponse.json({ error: 'Could not update renewal' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, autoRenew: body.autoRenew !== false });
}

const handlers = withDeskEvents('billing.order', { GET: deskGet, POST: deskPost });
export const GET = handlers.GET;
export const POST = handlers.POST;
