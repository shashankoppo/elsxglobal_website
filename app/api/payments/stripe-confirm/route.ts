export const dynamic = 'force-dynamic';

/**
 * Confirm a Stripe Checkout Session with the Stripe API before the browser
 * treats the order as paid. Query-string success is not proof of payment.
 */

import { NextResponse } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { getServiceRoleClient } from '@/lib/supabase/service-role';
import { loadPaymentSettingsRow } from '@/lib/billing/paymentSettings';
import { amountsMatch, expectedStripeMinor, stripePaidMinor } from '@/lib/billing/paymentAmount';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';

export async function POST(request: Request) {
  const supabase = createUserScopedClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    order_id?: string;
    session_id?: string;
  };
  const orderId = String(body.order_id || '').trim();
  const sessionId = String(body.session_id || '').trim();
  if (!orderId || !sessionId) {
    return NextResponse.json({ error: 'order_id and session_id required' }, { status: 400 });
  }

  try {
    const admin = getServiceRoleClient();
    const { data: order } = await admin
      .from('hosting_orders')
      .select('id, user_id, status, total, charge_currency, charge_amount_minor, stripe_payment_intent_id')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    if (String(order.user_id) !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const row = await loadPaymentSettingsRow();
    const secret = String(row?.stripe_secret_key || process.env.STRIPE_SECRET_KEY || '').trim();
    if (!secret.startsWith('sk_')) {
      return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 });
    }

    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: 'no-store',
    });
    const session = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return NextResponse.json({ error: 'Stripe session could not be confirmed' }, { status: 409 });
    }

    const meta = (session.metadata || {}) as Record<string, string>;
    if (meta.hosting_order_id && meta.hosting_order_id !== orderId) {
      return NextResponse.json({ error: 'Session does not match this order' }, { status: 409 });
    }
    if (String(session.payment_status || '') !== 'paid' && String(session.status || '') !== 'complete') {
      return NextResponse.json({ error: 'Payment is not complete' }, { status: 409 });
    }

    const paidCurrency = String(session.currency || '').toUpperCase();
    const expectedCurrency = String(order.charge_currency || 'INR').toUpperCase();
    if (paidCurrency && paidCurrency !== expectedCurrency) {
      return NextResponse.json({ error: 'Currency mismatch' }, { status: 409 });
    }
    if (!amountsMatch(stripePaidMinor(session), expectedStripeMinor(order))) {
      return NextResponse.json({ error: 'Amount mismatch' }, { status: 409 });
    }

    const st = String(order.status || '');
    if (['paid', 'provisioning', 'active', 'completed'].includes(st)) {
      return NextResponse.json({ success: true, already: true });
    }

    const piId = String(session.payment_intent || session.id || '');
    const result = await fulfillOrder(orderId, 'stripe', piId);
    if (!result.success) {
      return NextResponse.json({ error: 'Payment confirmed but fulfillment is pending' }, { status: 503 });
    }
    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    console.error('[stripe-confirm]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Unable to confirm payment' }, { status: 500 });
  }
}
