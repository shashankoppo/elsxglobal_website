import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import {
  CUSTOMER_SERVICE_LIST_SELECT,
  customerSafeServiceRows,
} from '@/lib/portal/customerServices';
import { CUSTOMER_SERVICE_LIST_SELECT_FALLBACK } from '@/lib/portal/customerServiceSelect';
import {
  CUSTOMER_INVOICE_SELECT,
  CUSTOMER_ORDER_SELECT,
  CUSTOMER_SUBSCRIPTION_SELECT,
  customerSafeInvoice,
  customerSafeOrder,
} from '@/lib/portal/customerPurchases';
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

type Row = Record<string, unknown>;

async function selectCustomerServices(
  session: ReturnType<typeof createUserScopedClient>,
  filter: { column: 'user_id' | 'org_id'; value?: string; values?: string[] },
) {
  const run = (select: string) => {
    const query = session.from('hosting_services').select(select).order('created_at', { ascending: false }).limit(500);
    if (filter.values) return query.in(filter.column, filter.values);
    return query.eq(filter.column, filter.value || '');
  };
  const primary = await run(CUSTOMER_SERVICE_LIST_SELECT);
  const result = primary.error ? await run(CUSTOMER_SERVICE_LIST_SELECT_FALLBACK) : primary;
  return {
    data: (result.data || []) as unknown as Row[],
    error: result.error,
  };
}

function mergeById(rows: Row[]): Row[] {
  const map = new Map<string, Row>();
  for (const row of rows) {
    const id = String(row.id || '');
    if (id && !map.has(id)) map.set(id, row);
  }
  return Array.from(map.values());
}

/**
 * Purchases lists the caller's orders and services.
 * Reads use the user-scoped client so RLS keeps rows on the signed-in account
 * (own user_id, email-matched orders, and org membership). Service-role is
 * not required: customers can SELECT their hosting_services rows, and org
 * members can SELECT org-stamped rows after the org-member policy restore.
 */
export async function GET() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = data.user.id;
  const email = (data.user.email || '').trim().toLowerCase();

  const { data: memberships } = await session
    .from('organization_members')
    .select('org_id, role, organizations(id, name, slug)')
    .eq('user_id', userId)
    .eq('status', 'active');
  const orgIds = Array.from(new Set((memberships || []).map((row: { org_id?: string }) => row.org_id).filter(Boolean))) as string[];

  try {
    const { syncUserSubscriptions } = await import('@/lib/billing/subscriptionLifecycle');
    await syncUserSubscriptions(session, userId);
  } catch {
    /* subscription table may be mid-migration */
  }

  const ownerIds = await listAccessibleOwnerIds(session, userId);
  const seatOwnerIds = ownerIds.filter((id) => id !== userId);

  const [
    byId,
    byEmail,
    seatOrders,
    orgOrders,
    servicesRes,
    seatServicesRes,
    orgServicesRes,
    invoicesRes,
    seatInvoicesRes,
    orgInvoicesRes,
    subscriptionsRes,
    seatSubscriptionsRes,
    orgSubscriptionsRes,
  ] = await Promise.all([
    session.from('hosting_orders').select(CUSTOMER_ORDER_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(500),
    email
      ? session.from('hosting_orders').select(CUSTOMER_ORDER_SELECT).ilike('user_email', email).order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
    seatOwnerIds.length
      ? session.from('hosting_orders').select(CUSTOMER_ORDER_SELECT).in('user_id', seatOwnerIds).order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
    orgIds.length
      ? session.from('hosting_orders').select(CUSTOMER_ORDER_SELECT).in('org_id', orgIds).order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
    selectCustomerServices(session, { column: 'user_id', value: userId }),
    seatOwnerIds.length
      ? selectCustomerServices(session, { column: 'user_id', values: seatOwnerIds })
      : Promise.resolve({ data: [] as Row[], error: null }),
    orgIds.length
      ? selectCustomerServices(session, { column: 'org_id', values: orgIds })
      : Promise.resolve({ data: [] as Row[], error: null }),
    session.from('hosting_invoices').select(CUSTOMER_INVOICE_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(500),
    seatOwnerIds.length
      ? session.from('hosting_invoices').select(CUSTOMER_INVOICE_SELECT).in('user_id', seatOwnerIds).order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
    orgIds.length
      ? session.from('hosting_invoices').select(CUSTOMER_INVOICE_SELECT).order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
    session.from('hosting_subscriptions').select(CUSTOMER_SUBSCRIPTION_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(500),
    seatOwnerIds.length
      ? session.from('hosting_subscriptions').select(CUSTOMER_SUBSCRIPTION_SELECT).in('user_id', seatOwnerIds).order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
    orgIds.length
      ? session.from('hosting_subscriptions').select(CUSTOMER_SUBSCRIPTION_SELECT).in('org_id', orgIds).order('created_at', { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as Row[], error: null }),
  ]);

  const orders = mergeById([...(byId.data || []), ...(byEmail.data || []), ...(seatOrders.data || []), ...(orgOrders.data || [])])
    .map((row) => customerSafeOrder(row))
    .filter(Boolean);
  if (servicesRes.error) {
    return NextResponse.json({ error: 'Services could not be loaded.' }, { status: 500 });
  }
  const services = customerSafeServiceRows(
    mergeById([...(servicesRes.data || []), ...(seatServicesRes.data || []), ...(orgServicesRes.data || [])]),
  );
  return NextResponse.json({
    orders,
    services,
    invoices: mergeById([...(invoicesRes.data || []), ...(seatInvoicesRes.data || []), ...(orgInvoicesRes.data || [])])
      .map((row) => customerSafeInvoice(row))
      .filter(Boolean),
    subscriptions: mergeById([
      ...(subscriptionsRes.data || []),
      ...(seatSubscriptionsRes.data || []),
      ...(orgSubscriptionsRes.data || []),
    ]),
    organizations: memberships || [],
    warning: byId.error || servicesRes.error || invoicesRes.error ? 'Some purchase records could not be read.' : null,
  });
}
