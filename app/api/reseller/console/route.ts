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

  const { data: payouts } = await ctx.admin
    .from('reseller_payouts')
    .select('id, amount_paise, status, note, created_at')
    .eq('reseller_id', ctx.reseller.id)
    .order('created_at', { ascending: false })
    .limit(20);

  return NextResponse.json({
    reseller: ctx.reseller,
    customers: links || [],
    orders,
    payouts: payouts || [],
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  if (body?.action === 'record_payout') {
    const session = createUserScopedClient();
    const { data, error } = await session.auth.getUser();
    if (error || !data.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { isStaffAdminFromAppMetadata } = await import('@/lib/billing/adminPrivilege');
    if (!isStaffAdminFromAppMetadata(data.user)) {
      return NextResponse.json({ error: 'Only staff can record a payout' }, { status: 403 });
    }
    const resellerId = String(body.resellerId || '');
    const amountPaise = Number(body.amountPaise);
    const note = String(body.note || '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(resellerId) || !Number.isInteger(amountPaise) || amountPaise <= 0 || note.length < 8) {
      return NextResponse.json({ error: 'Reseller id, a positive paise amount, and a note are required' }, { status: 400 });
    }
    const admin = createServiceClient();
    const { error: insertError } = await admin.from('reseller_payouts').insert({
      reseller_id: resellerId,
      amount_paise: amountPaise,
      note,
      recorded_by: data.user.id,
    });
    if (insertError) return NextResponse.json({ error: 'The payout was not recorded' }, { status: 503 });
    return NextResponse.json({ ok: true, message: 'Payout recorded. No bank transfer was sent.' });
  }

  const ctx = await ownReseller();
  if ('error' in ctx && ctx.error) return ctx.error;
  if (!ctx.reseller || ctx.reseller.status !== 'active') {
    return NextResponse.json({ error: 'No active reseller account for this user' }, { status: 403 });
  }

  const email = String(body.email || '').trim().toLowerCase();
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
