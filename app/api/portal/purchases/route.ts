import { NextResponse } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';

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

export async function GET() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = data.user.id;
  const email = (data.user.email || '').trim().toLowerCase();
  let admin;
  try {
    admin = createServiceClient();
  } catch {
    return NextResponse.json({ orders: [], services: [], invoices: [], warning: 'Database client is not configured.' });
  }

  const { data: memberships } = await admin
    .from('organization_members')
    .select('org_id, role, organizations(id, name, slug)')
    .eq('user_id', userId)
    .eq('status', 'active');
  const orgIds = Array.from(new Set((memberships || []).map((row: { org_id?: string }) => row.org_id).filter(Boolean))) as string[];

  try {
    const { syncUserSubscriptions } = await import('@/lib/billing/subscriptionLifecycle');
    await syncUserSubscriptions(admin, userId);
  } catch {
    /* subscription table may be mid-migration */
  }

  const [byId, byEmail, servicesRes, orgServicesRes, invoicesRes, subscriptionsRes] = await Promise.all([
    admin.from('hosting_orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    email
      ? admin.from('hosting_orders').select('*').ilike('user_email', email).order('created_at', { ascending: false }).limit(50)
      : Promise.resolve({ data: [] as Row[], error: null }),
    admin.from('hosting_services').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    orgIds.length
      ? admin.from('hosting_services').select('*').in('org_id', orgIds).order('created_at', { ascending: false }).limit(50)
      : Promise.resolve({ data: [] as Row[], error: null }),
    admin.from('hosting_invoices').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
    admin.from('hosting_subscriptions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
  ]);

  const orders = mergeById([...(byId.data || []), ...(byEmail.data || [])]);
  const services = mergeById([...(servicesRes.data || []), ...(orgServicesRes.data || [])]);
  return NextResponse.json({
    orders,
    services,
    invoices: invoicesRes.data || [],
    subscriptions: subscriptionsRes.data || [],
    organizations: memberships || [],
    warning: byId.error || servicesRes.error || invoicesRes.error ? 'Some purchase records could not be read.' : null,
  });
}
