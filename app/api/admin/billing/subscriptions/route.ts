export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/billing/adminAuth';
import { denyUnlessAdminPermission } from '@/lib/billing/adminBillingGate';
import { subscriptionDisplayPaise } from '@/lib/billing/subscriptionAmount';
import { getPlan } from '@/lib/platform/plan-registry';
import { isUuidLike, sanitizeAdminSearch } from '@/lib/admin/ops-search';

const SUBSCRIPTION_SELECT =
  'id, user_id, order_id, plan_id, plan_name, billing_cycle, status, current_period_end, amount, amount_paise, currency, auto_renew, service_id, created_at, updated_at, hosting_orders(user_email)';

type SubscriptionRow = {
  amount?: unknown;
  amount_paise?: unknown;
  plan_id?: unknown;
  plan_name?: unknown;
  hosting_orders?: { user_email?: string | null } | { user_email?: string | null }[] | null;
  [key: string]: unknown;
};

function orderEmail(row: SubscriptionRow): string | null {
  const joined = row.hosting_orders;
  if (Array.isArray(joined)) return joined[0]?.user_email ? String(joined[0].user_email) : null;
  return joined?.user_email ? String(joined.user_email) : null;
}

function presentSubscription(row: SubscriptionRow) {
  const planId = row.plan_id ? String(row.plan_id) : '';
  const plan = planId ? getPlan(planId) : undefined;
  const paise = subscriptionDisplayPaise(row) || 0;
  return {
    ...row,
    user_email: orderEmail(row),
    plan_name: String(row.plan_name || plan?.name || planId || 'VaultHost'),
    next_invoice_amount_paise: paise,
    hosting_plans: { id: planId || null, name: plan?.name || String(row.plan_name || planId || 'VaultHost') },
  };
}

function periodAmountPaise(plan: NonNullable<ReturnType<typeof getPlan>>, cycle: string): number {
  if (cycle === 'annual') return Math.round(plan.price_annual_paise * 12);
  return Math.round(plan.price_monthly_paise);
}

async function applySubscriptionSearch(
  admin: { from: (table: string) => any },
  query: any,
  search: string
) {
  if (!search) return query;
  if (isUuidLike(search)) {
    return query.or(`id.eq.${search},user_id.eq.${search},order_id.eq.${search},service_id.eq.${search}`);
  }
  const parts = [`plan_id.ilike.%${search}%`, `plan_name.ilike.%${search}%`];
  const { data: orders } = await admin
    .from('hosting_orders')
    .select('id, user_id')
    .ilike('user_email', `%${search}%`)
    .limit(200);
  const orderIds = Array.from(new Set((orders || []).map((row: { id?: string }) => String(row.id || '')).filter(Boolean)));
  const userIds = Array.from(new Set((orders || []).map((row: { user_id?: string }) => String(row.user_id || '')).filter(Boolean)));
  if (orderIds.length) parts.push(`order_id.in.(${orderIds.join(',')})`);
  if (userIds.length) parts.push(`user_id.in.(${userIds.join(',')})`);
  return query.or(parts.join(','));
}

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.authorized || !auth.supabaseAdmin) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status });
  }
  const denied = denyUnlessAdminPermission(auth, 'admin.read');
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get('status') || 'all';
  const page = Math.max(parseInt(searchParams.get('page') || '1', 10), 1);
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '20', 10), 1), 100);
  const offset = (page - 1) * limit;
  const search = sanitizeAdminSearch(searchParams.get('search'));

  try {
    let query = auth.supabaseAdmin
      .from('hosting_subscriptions')
      .select(SUBSCRIPTION_SELECT, { count: 'exact' })
      .order('created_at', { ascending: false });

    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    query = await applySubscriptionSearch(auth.supabaseAdmin, query, search);

    query = query.range(offset, offset + limit - 1);

    let { data: subscriptions, count, error } = await query as {
      data: SubscriptionRow[] | null;
      count: number | null;
      error: { message?: string } | null;
    };
    if (error) {
      let fallback = auth.supabaseAdmin
        .from('hosting_subscriptions')
        .select(
          'id, user_id, order_id, plan_id, plan_name, billing_cycle, status, current_period_end, amount, amount_paise, currency, auto_renew, service_id, created_at, updated_at',
          { count: 'exact' }
        )
        .order('created_at', { ascending: false });
      if (statusFilter && statusFilter !== 'all') fallback = fallback.eq('status', statusFilter);
      fallback = await applySubscriptionSearch(auth.supabaseAdmin, fallback, search);
      fallback = fallback.range(offset, offset + limit - 1);
      const retry = await fallback;
      subscriptions = (retry.data || null) as SubscriptionRow[] | null;
      count = retry.count;
      error = retry.error;
    }

    if (error) {
      console.warn('hosting_subscriptions query warning');
      return NextResponse.json({ error: 'Unable to load subscriptions' }, { status: 503 });
    }

    const rows = ((subscriptions || []) as SubscriptionRow[]).map(presentSubscription);

    const { data: allSubs } = await auth.supabaseAdmin
      .from('hosting_subscriptions')
      .select('status, amount, amount_paise, billing_cycle');

    const statsRows = allSubs || [];
    const totalActive = statsRows.filter((s) => s.status === 'active').length;
    const totalTrialing = statsRows.filter((s) => s.status === 'trialing').length;
    const totalPastDue = statsRows.filter((s) => s.status === 'past_due').length;

    const totalMrrPaise = statsRows.reduce((sum, s) => {
      if (s.status !== 'active') return sum;
      const amt = subscriptionDisplayPaise(s) || 0;
      return sum + (s.billing_cycle === 'annual' ? Math.round(amt / 12) : amt);
    }, 0);

    return NextResponse.json({
      success: true,
      subscriptions: rows,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
      stats: {
        activeCount: totalActive,
        trialingCount: totalTrialing,
        pastDueCount: totalPastDue,
        totalMrrPaise,
      },
    });
  } catch {
    console.error('Subscriptions GET error');
    return NextResponse.json({ error: 'Unable to load subscriptions' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.authorized || !auth.supabaseAdmin) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status });
  }
  const denied = denyUnlessAdminPermission(auth, 'admin.invoices.write');
  if (denied) return denied;

  try {
    const body = await request.json();
    const { action, subscriptionId, planId, reason } = body;

    if (!subscriptionId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields: subscriptionId, action' },
        { status: 400 }
      );
    }

    const validActions = ['cancel', 'pause', 'resume', 'upgrade', 'downgrade'];
    if (!validActions.includes(action)) {
      return NextResponse.json(
        {
          error:
            action === 'apply_credit'
              ? 'Issue wallet credit from the credits desk. Subscription rows do not store a credit balance.'
              : `Invalid action. Must be one of: ${validActions.join(', ')}`,
        },
        { status: 400 }
      );
    }

    const { data: subscription, error: fetchError } = await auth.supabaseAdmin
      .from('hosting_subscriptions')
      .select('id, user_id, plan_id, plan_name, billing_cycle, status, amount, amount_paise, auto_renew, service_id')
      .eq('id', subscriptionId)
      .maybeSingle();

    if (fetchError || !subscription) {
      return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (action === 'cancel') {
      updatePayload.status = 'cancelled';
      updatePayload.auto_renew = false;
    } else if (action === 'pause') {
      updatePayload.status = 'paused';
      updatePayload.auto_renew = false;
    } else if (action === 'resume') {
      updatePayload.status = 'active';
      updatePayload.auto_renew = true;
    } else if (action === 'upgrade' || action === 'downgrade') {
      if (!planId) {
        return NextResponse.json({ error: 'planId is required for upgrade/downgrade' }, { status: 400 });
      }
      const plan = getPlan(String(planId));
      if (!plan || plan.is_active === false) {
        return NextResponse.json({ error: 'Choose an active plan from the catalog' }, { status: 400 });
      }
      const paise = periodAmountPaise(plan, String(subscription.billing_cycle || 'monthly'));
      updatePayload.plan_id = plan.id;
      updatePayload.plan_name = plan.name;
      updatePayload.amount_paise = paise;
      updatePayload.amount = Math.round(paise) / 100;
    }

    const { data: updated, error: updateError } = await auth.supabaseAdmin
      .from('hosting_subscriptions')
      .update(updatePayload)
      .eq('id', subscriptionId)
      .select('id, user_id, order_id, plan_id, plan_name, billing_cycle, status, current_period_end, amount, amount_paise, currency, auto_renew, service_id, created_at, updated_at')
      .single();

    if (updateError) {
      return NextResponse.json({ error: 'Subscription could not be updated' }, { status: 400 });
    }

    let serviceNote: string | null = null;
    const serviceId = subscription.service_id ? String(subscription.service_id) : '';
    if (serviceId && (action === 'pause' || action === 'resume' || action === 'upgrade' || action === 'downgrade')) {
      if (action === 'upgrade' || action === 'downgrade') {
        await auth.supabaseAdmin
          .from('hosting_services')
          .update({
            plan_id: updatePayload.plan_id,
            plan_name: updatePayload.plan_name,
            updated_at: new Date().toISOString(),
          })
          .eq('id', serviceId);
        serviceNote = 'Linked service plan label updated. Hypervisor resize stays staff-managed.';
      } else {
        const { runAdminServiceCommand } = await import('@/lib/admin/serviceOps');
        const command = await runAdminServiceCommand(auth.supabaseAdmin, {
          serviceId,
          command: action === 'pause' ? 'suspend' : 'start',
        });
        serviceNote = command.message;
      }
    }

    return NextResponse.json({
      success: true,
      action,
      subscription: presentSubscription(updated as SubscriptionRow),
      reason: reason || null,
      serviceNote,
    });
  } catch {
    console.error('Subscriptions POST error');
    return NextResponse.json({ error: 'Subscription action failed' }, { status: 500 });
  }
}
