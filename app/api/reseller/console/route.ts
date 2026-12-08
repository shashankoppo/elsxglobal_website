import { NextResponse } from 'next/server';
import { createServiceClient, createUserScopedClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

async function ownReseller() {
  const session = createUserScopedClient();
  const { data, error } = await session.auth.getUser();
  if (error || !data.user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const admin = createServiceClient();
  const { data: reseller } = await admin
    .from('resellers')
    .select('id, company_name, margin_percent, credit_limit_paise, balance_paise, status, jurisdiction, gst_number, tax_id')
    .eq('user_id', data.user.id)
    .maybeSingle();
  return { user: data.user, admin, reseller };
}

export async function GET() {
  const ctx = await ownReseller();
  if ('error' in ctx && ctx.error) return ctx.error;
  if (!ctx.reseller) {
    return NextResponse.json({ reseller: null, customers: [], orders: [] });
  }
  if (ctx.reseller.status !== 'active') {
    return NextResponse.json({ reseller: ctx.reseller, customers: [], orders: [], blocked: true });
  }

  const { data: links } = await ctx.admin
    .from('reseller_customers')
    .select('id, customer_user_id, created_at')
    .eq('reseller_id', ctx.reseller.id);

  const ids = (links || []).map((l) => l.customer_user_id).filter(Boolean);
  let orders: Array<Record<string, unknown>> = [];
  if (ids.length) {
    const { data } = await ctx.admin
      .from('hosting_orders')
      .select('id, user_id, plan_name, status, total, currency, created_at')
      .in('user_id', ids)
      .order('created_at', { ascending: false })
      .limit(50);
    orders = data || [];
  }

  return NextResponse.json({
    reseller: ctx.reseller,
    customers: links || [],
    orders,
  });
}

export async function POST(request: Request) {
  const ctx = await ownReseller();
  if ('error' in ctx && ctx.error) return ctx.error;
  if (!ctx.reseller || ctx.reseller.status !== 'active') {
    return NextResponse.json({ error: 'No active reseller account for this user' }, { status: 403 });
  }

  let email = '';
  try {
    const body = await request.json();
    email = String(body.email || '').trim().toLowerCase();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'A valid customer email is required' }, { status: 400 });
  }

  const { withPgClient } = await import('@/lib/db/pgFallback');
  const customerId = await withPgClient(async (client) => {
    const res = await client.query(
      `SELECT id::text AS id FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
      [email]
    );
    return res.rows?.[0]?.id as string | undefined;
  }).catch(() => undefined);

  if (!customerId) {
    return NextResponse.json({ error: 'That email is not a portal user yet' }, { status: 404 });
  }
  if (customerId === ctx.user.id) {
    return NextResponse.json({ error: 'You cannot link your own login as a customer' }, { status: 400 });
  }

  const { error } = await ctx.admin.from('reseller_customers').upsert(
    { reseller_id: ctx.reseller.id, customer_user_id: customerId },
    { onConflict: 'reseller_id,customer_user_id' }
  );
  if (error) {
    return NextResponse.json({ error: 'Could not link that customer' }, { status: 400 });
  }
  return NextResponse.json({ ok: true, customer_user_id: customerId });
}
