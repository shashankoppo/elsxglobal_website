export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';
import { getRazorpayCredentials } from '@/lib/billing/paymentSettings';
import { createClient } from '@/lib/supabase/resilientClient';
import {
  pgFindOneByColumn,
} from '@/lib/db/pgFallback';
import { claimWebhookEvent, finishWebhookEvent } from '@/lib/billing/webhookEvents';

export async function POST(req: Request) {
  let webhookAdmin: { from: (table: string) => any } | null = null;
  let claimedEventId = '';
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    }

    const creds = await getRazorpayCredentials();
    const secret = creds.webhookSecret;

    if (!secret) {
      console.error('Razorpay webhook secret not configured');
      return NextResponse.json({ error: 'Webhook not configured' }, { status: 500 });
    }

    const expectedSignature = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const signatureBuf = Buffer.from(signature, 'utf8');
    const isValid =
      expectedBuf.length === signatureBuf.length && crypto.timingSafeEqual(expectedBuf, signatureBuf);

    if (!isValid) {
      console.error('Razorpay webhook: invalid signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const event = JSON.parse(rawBody) as {
      event?: string;
      id?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; notes?: Record<string, unknown>; invoice_id?: string } };
        payment_link?: { entity?: { id?: string; amount?: number; reference_id?: string; notes?: Record<string, unknown> } };
      };
    };
    console.log(`Razorpay webhook event: ${event.event}`);

    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Server config error' }, { status: 500 });
    }
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });
    webhookAdmin = supabaseAdmin;

    const paymentEntity = event.payload?.payment?.entity;
    const claim = await claimWebhookEvent(supabaseAdmin, {
      eventId: event.id || '',
      eventType: event.event,
      paymentId: paymentEntity?.id || null,
      razorpayOrderId: paymentEntity?.order_id || null,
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
        await finishWebhookEvent(supabaseAdmin, 'razorpay', claim.eventId, 'processed');
      } else {
        await finishWebhookEvent(supabaseAdmin, 'razorpay', claim.eventId, 'failed');
      }
      return NextResponse.json(body, { status });
    };

    if (event.event === 'payment_link.paid' || event.event === 'payment.captured') {
      const payment = event.payload?.payment?.entity;
      const paymentLink = event.payload?.payment_link?.entity;
      if (event.event === 'payment_link.paid' || (!payment?.order_id && paymentLink?.id)) {
        const { fulfillRenewalPaymentLink, paidPaiseFromRazorpayPayload } = await import('@/lib/billing/renewalLinkPay');
        const paid = await fulfillRenewalPaymentLink(supabaseAdmin, {
          paymentLinkId: paymentLink?.id || payment?.invoice_id || null,
          paymentId: payment?.id || null,
          razorpayOrderId: payment?.order_id || null,
          referenceId: paymentLink?.reference_id || null,
          notes: (paymentLink?.notes || payment?.notes || null) as Record<string, unknown> | null,
          paidPaise: paidPaiseFromRazorpayPayload(payment || { amount: paymentLink?.amount }),
        });
        if (paid.handled) {
          if (!paid.success) {
            return settle(
              { error: paid.error || 'Renewal payment could not be applied', received: false },
              paid.status || 503,
            );
          }
          return settle({ received: true, fulfilled: true, renewal: true });
        }
        if (event.event === 'payment_link.paid') {
          return settle({ error: 'Renewal payment link not found', received: false }, 503);
        }
      }

      if (!payment?.id || !payment.order_id) {
        return settle({ error: 'Invalid payload' }, 400);
      }

      const razorpay_payment_id = payment.id;
      const razorpay_order_id = payment.order_id;

      let matchedOrder: Record<string, unknown> | null = null;
      try {
        const { data: directMatch, error: dErr } = await supabaseAdmin
          .from('hosting_orders')
          .select('id, status, total')
          .eq('razorpay_order_id', razorpay_order_id)
          .maybeSingle();
        if (!dErr && directMatch) matchedOrder = directMatch as Record<string, unknown>;
      } catch {
        /* fall through */
      }

      if (!matchedOrder) {
        matchedOrder = (await pgFindOneByColumn(
          'hosting_orders',
          'razorpay_order_id',
          razorpay_order_id
        ).catch(() => null)) as Record<string, unknown> | null;
      }

      if (!matchedOrder) {
        try {
          const { data: txMatch, error: txErr } = await supabaseAdmin
            .from('hosting_orders')
            .select('id, status, total')
            .eq('transaction_id', razorpay_order_id)
            .maybeSingle();
          if (!txErr && txMatch) matchedOrder = txMatch as Record<string, unknown>;
        } catch {
          /* fall through */
        }
      }

      if (!matchedOrder) {
        matchedOrder = (await pgFindOneByColumn(
          'hosting_orders',
          'transaction_id',
          razorpay_order_id
        ).catch(() => null)) as Record<string, unknown> | null;
      }

      if (!matchedOrder) {
        const { fulfillRenewalPaymentLink, paidPaiseFromRazorpayPayload } = await import('@/lib/billing/renewalLinkPay');
        const paid = await fulfillRenewalPaymentLink(supabaseAdmin, {
          paymentLinkId: paymentLink?.id || payment.invoice_id || null,
          paymentId: razorpay_payment_id,
          razorpayOrderId: razorpay_order_id,
          referenceId: paymentLink?.reference_id || null,
          notes: (payment.notes || paymentLink?.notes || null) as Record<string, unknown> | null,
          paidPaise: paidPaiseFromRazorpayPayload(payment),
        });
        if (paid.handled) {
          if (!paid.success) {
            return settle(
              { error: paid.error || 'Renewal payment could not be applied', received: false },
              paid.status || 503,
            );
          }
          return settle({ received: true, fulfilled: true, renewal: true });
        }
        const { settleWalletTopup } = await import('@/lib/billing/walletTopup');
        const { razorpayPaidPaise } = await import('@/lib/billing/paymentAmount');
        const topup = await settleWalletTopup(supabaseAdmin, {
          razorpayOrderId: razorpay_order_id,
          paymentId: razorpay_payment_id,
          paidPaise: razorpayPaidPaise(payment),
        });
        if (topup.handled) {
          if (!topup.success) {
            return settle(
              { error: topup.error || 'Wallet top-up could not be applied', received: false },
              topup.status || 503,
            );
          }
          return settle({ received: true, fulfilled: true, wallet: true });
        }
        console.error(
          `Razorpay webhook: payment ${razorpay_payment_id} captured for order ${razorpay_order_id} but no matching internal order found`
        );
        return settle({ error: 'Order not found', received: false }, 503);
      }

      const { inrToPaise, amountsMatch, razorpayPaidPaise } = await import('@/lib/billing/paymentAmount');
      const expectedPaise = inrToPaise(matchedOrder.total);
      const paidPaise = razorpayPaidPaise(payment);
      if (!amountsMatch(paidPaise, expectedPaise)) {
        console.error('[razorpay webhook] amount mismatch', {
          orderId: matchedOrder.id,
          paidPaise,
          expectedPaise,
        });
        return settle({ error: 'Amount mismatch', received: false }, 409);
      }

      const result = await fulfillOrder(String(matchedOrder.id), 'razorpay', razorpay_payment_id);
      console.log(`Webhook fulfillment result for order ${matchedOrder.id}:`, result.success);

      // W1.0: strict claim fail-closed → 503 so Razorpay retries (do not ack as fulfilled)
      if (result.failClosed) {
        return settle({ error: 'Claim path temporarily unavailable', received: false }, 503);
      }
      if (!result.success) {
        return settle({ error: 'Fulfillment failed', received: false }, 503);
      }

      return settle({ received: true, fulfilled: true });
    }

    if (event.event === 'payment.failed') {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id) {
        const patch = { status: 'payment_failed', payment_status: 'failed', updated_at: new Date().toISOString() };
        const open = ['pending', 'pending_payment', 'payment_cancelled', 'processing'];
        const { error: failErr } = await supabaseAdmin
          .from('hosting_orders')
          .update(patch)
          .eq('razorpay_order_id', payment.order_id)
          .in('status', open);
        if (failErr) {
          const { sql } = await import('@/lib/zerotrust/db');
          await sql(
            `UPDATE public.hosting_orders SET status = 'payment_failed', payment_status = 'failed', updated_at = now()
              WHERE razorpay_order_id = $1 AND status = ANY($2::text[])`,
            [payment.order_id, open],
          ).catch(() => undefined);
        }
        try {
          const { data: failedOrder } = await supabaseAdmin
            .from('hosting_orders')
            .select('id, user_id, user_email, plan_name')
            .eq('razorpay_order_id', payment.order_id)
            .maybeSingle();
          if (failedOrder?.id) {
            const { publishBusEvent } = await import('@/lib/bus/eventBus');
            await publishBusEvent(supabaseAdmin, {
              channel: 'billing.order',
              eventType: 'billing.payment_failed',
              modelId: 'sale.order',
              recordId: String(failedOrder.id),
              payload: {
                orderId: failedOrder.id,
                order_id: failedOrder.id,
                userId: failedOrder.user_id,
                email: failedOrder.user_email,
              },
            });
            const { announcePaymentFailed } = await import('@/lib/billing/lifecycleNotify');
            await announcePaymentFailed(supabaseAdmin, {
              userId: failedOrder.user_id ? String(failedOrder.user_id) : null,
              email: failedOrder.user_email ? String(failedOrder.user_email) : null,
              orderId: String(failedOrder.id),
              planName: failedOrder.plan_name ? String(failedOrder.plan_name) : null,
            });
          }
        } catch {
          /* automation tables exist after migration */
        }
      }
      return settle({ received: true });
    }

    return settle({ received: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Razorpay webhook error:', msg);
    if (webhookAdmin && claimedEventId) {
      await finishWebhookEvent(webhookAdmin as never, 'razorpay', claimedEventId, 'failed').catch(() => undefined);
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
