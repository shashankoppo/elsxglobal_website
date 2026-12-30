export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/resilientClient';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';
import { loadPaymentSettingsRow } from '@/lib/billing/paymentSettings';
import { verifyStripeWebhookSignature } from '@/lib/payments';
import { claimWebhookEvent, finishWebhookEvent } from '@/lib/billing/webhookEvents';

export async function POST(req: Request) {
  let webhookAdmin: { from: (table: string) => any } | null = null;
  let claimedEventId = '';
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('stripe-signature');
    const row = await loadPaymentSettingsRow();
    const secret = String(
      row?.stripe_webhook_secret || process.env.STRIPE_WEBHOOK_SECRET || ''
    ).trim();

    if (!secret) {
      return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
    }

    const valid = await verifyStripeWebhookSignature(rawBody, signature, secret);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const event = JSON.parse(rawBody) as {
      id?: string;
      type?: string;
      data?: { object?: Record<string, unknown> };
    };

    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Server config error' }, { status: 500 });
    }
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });
    webhookAdmin = admin;

    const claim = await claimWebhookEvent(admin, {
      provider: 'stripe',
      eventId: event.id || '',
      eventType: event.type,
      paymentId: String(event.data?.object?.id || ''),
      rawBody,
    });
    if (claim.duplicate) {
      return NextResponse.json({ received: true, message: 'Duplicate event' });
    }
    if (claim.failed || !claim.claimed) {
      return NextResponse.json({ error: 'Webhook claim unavailable', received: false }, { status: 503 });
    }
    claimedEventId = claim.eventId;
    const settle = async (body: Record<string, unknown>, status = 200) => {
      if (status >= 200 && status < 300) {
        await finishWebhookEvent(admin, 'stripe', claim.eventId, 'processed');
      } else {
        await finishWebhookEvent(admin, 'stripe', claim.eventId, 'failed');
      }
      return NextResponse.json(body, { status });
    };

    if (event.type === 'payment_intent.succeeded' || event.type === 'checkout.session.completed') {
      const obj = event.data?.object || {};
      if (event.type === 'checkout.session.completed' && String(obj.payment_status || '') !== 'paid') {
        return settle({ error: 'Payment is not complete', received: false }, 409);
      }
      const piId = String(obj.payment_intent || obj.id || '');
      const meta = (obj.metadata || {}) as Record<string, string>;
      let orderId = meta.hosting_order_id || '';

      if (!orderId && piId) {
        const { data: matched } = await admin
          .from('hosting_orders')
          .select('id, status')
          .eq('stripe_payment_intent_id', piId)
          .maybeSingle();
        orderId = matched?.id ? String(matched.id) : '';
      }

      if (!orderId) {
        return settle({ error: 'Order not found', received: false }, 503);
      }

      const { data: order } = await admin
        .from('hosting_orders')
        .select('id, total, charge_currency, charge_amount_minor, billing_country')
        .eq('id', orderId)
        .maybeSingle();
      if (!order) {
        return settle({ error: 'Order not found', received: false }, 503);
      }
      const { amountsMatch, stripePaidMinor, expectedStripeMinor } = await import('@/lib/billing/paymentAmount');
      const paidCurrency = String(obj.currency || '').toUpperCase();
      const paidMinor = stripePaidMinor(obj);
      const expectedCurrency = String(order.charge_currency || 'INR').toUpperCase();
      const expectedMinor = expectedStripeMinor(order);
      if (paidCurrency && paidCurrency !== expectedCurrency) {
        console.error('[stripe webhook] currency mismatch', { orderId, paidCurrency, expectedCurrency });
        return settle({ error: 'Currency mismatch', received: false }, 409);
      }
      if (!amountsMatch(paidMinor, expectedMinor)) {
        console.error('[stripe webhook] amount mismatch', { orderId, paidMinor, expectedMinor });
        return settle({ error: 'Amount mismatch', received: false }, 409);
      }

      const result = await fulfillOrder(orderId, 'stripe', piId);
      if (result.failClosed) {
        return settle({ error: 'Claim path temporarily unavailable', received: false }, 503);
      }
      if (!result.success) {
        return settle({ error: 'Fulfillment failed', received: false }, 503);
      }
      return settle({ received: true, fulfilled: true });
    }

    return settle({ received: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('Stripe webhook error:', msg);
    if (webhookAdmin && claimedEventId) {
      await finishWebhookEvent(webhookAdmin as never, 'stripe', claimedEventId, 'failed').catch(() => undefined);
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
