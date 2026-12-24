import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import {
  CUSTOMER_SERVICE_LIST_SELECT,
  customerSafeServiceRows,
} from '@/lib/portal/customerServices';

export const dynamic = 'force-dynamic';

type Row = Record<string, unknown>;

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

  const [byId, byEmail, servicesRes, orgServicesRes, invoicesRes, subscriptionsRes] = await Promise.all([
    session.from('hosting_orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    email
      ? session.from('hosting_orders').select('*').ilike('user_email', email).order('created_at', { ascending: false }).limit(50)
      : Promise.resolve({ data: [] as Row[], error: null }),
    session.from('hosting_services').select(CUSTOMER_SERVICE_LIST_SELECT).eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    orgIds.length
      ? session.from('hosting_services').select(CUSTOMER_SERVICE_LIST_SELECT).in('org_id', orgIds).order('created_at', { ascending: false }).limit(50)
      : Promise.resolve({ data: [] as Row[], error: null }),
    session.from('hosting_invoices').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    session.from('hosting_subscriptions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
  ]);

  const orders = mergeById([...(byId.data || []), ...(byEmail.data || [])]);
  const services = customerSafeServiceRows(
    mergeById([...(servicesRes.data || []), ...(orgServicesRes.data || [])]),
  );
  return NextResponse.json({
    orders,
    services,
    invoices: invoicesRes.data || [],
    subscriptions: subscriptionsRes.data || [],
    organizations: memberships || [],
    warning: byId.error || servicesRes.error || invoicesRes.error ? 'Some purchase records could not be read.' : null,
  });
}
