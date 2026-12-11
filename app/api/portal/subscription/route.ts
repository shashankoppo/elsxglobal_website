import { NextResponse } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';
import { setSubscriptionAutoRenew } from '@/lib/billing/subscriptionLifecycle';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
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

  let admin;
  try {
    admin = createServiceClient();
  } catch {
    return NextResponse.json({ error: 'Billing is not configured' }, { status: 500 });
  }

  const { data: sub } = await admin
    .from('hosting_subscriptions')
    .select('id,user_id,org_id')
    .eq('id', subscriptionId)
    .maybeSingle();
  if (!sub) return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });

  let allowed = sub.user_id === data.user.id;
  if (!allowed && sub.org_id) {
    const { data: member } = await admin
      .from('organization_members')
      .select('role')
      .eq('org_id', sub.org_id)
      .eq('user_id', data.user.id)
      .eq('status', 'active')
      .maybeSingle();
    allowed = Boolean(member && ['owner', 'billing'].includes(String(member.role)));
  }
  if (!allowed) return NextResponse.json({ error: 'You cannot change this renewal' }, { status: 403 });

  try {
    await setSubscriptionAutoRenew(admin, subscriptionId, body.autoRenew !== false);
  } catch {
    return NextResponse.json({ error: 'Could not update renewal' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, autoRenew: body.autoRenew !== false });
}
