export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';
import { getRazorpayCredentials } from '@/lib/billing/paymentSettings';
import { pgFindOneByColumn } from '@/lib/db/pgFallback';
import { captureServerEvent } from '@/lib/posthog-server';
import { logServer, flushServerLogs } from '@/lib/posthog-logs';

export async function POST(req: Request) {
  try {
    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !orderId) {
      return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
    }

    const creds = await getRazorpayCredentials();
    if (!creds.keySecret) {
      console.error('Razorpay secret is missing. Cannot verify signature.');
      return NextResponse.json(
        { error: 'Payment gateway configuration is missing on the server.' },
        { status: 500 }
      );
    }

    const generated_signature = crypto
      .createHmac('sha256', creds.keySecret)
      .update(razorpay_order_id + '|' + razorpay_payment_id)
      .digest('hex');

    const expectedBuf = Buffer.from(generated_signature, 'utf8');
    const signatureBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const isValid =
      expectedBuf.length === signatureBuf.length && crypto.timingSafeEqual(expectedBuf, signatureBuf);

    if (!isValid) {
      logServer('warn', 'Razorpay payment signature verification failed', { order_id: String(orderId) });
      await flushServerLogs();
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    let order: Record<string, unknown> | null = null;
    try {
      const { data: oData, error: orderErr } = await supabaseAdmin
        .from('hosting_orders')
        .select('id, user_id, status, razorpay_order_id')
        .eq('id', orderId)
        .maybeSingle();
      if (!orderErr && oData) order = oData as Record<string, unknown>;
    } catch {
      /* fall through */
    }
    if (!order) {
      order = (await pgFindOneByColumn('hosting_orders', 'id', orderId).catch(() => null)) as Record<
        string,
        unknown
      > | null;
    }
    if (!order && razorpay_order_id) {
      order = (await pgFindOneByColumn(
        'hosting_orders',
        'razorpay_order_id',
        razorpay_order_id
      ).catch(() => null)) as Record<string, unknown> | null;
    }

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (!order.razorpay_order_id) {
      return NextResponse.json({ error: 'Order has no Razorpay transaction associated' }, { status: 400 });
    }
    if (order.razorpay_order_id !== razorpay_order_id) {
      return NextResponse.json({ error: 'Order transaction mismatch' }, { status: 400 });
    }

    const orderStatus = String(order.status || '');
    if (['completed', 'paid', 'active', 'provisioning'].includes(orderStatus)) {
      return NextResponse.json({ success: true, message: 'Order already fulfilled' });
    }

    const result = await fulfillOrder(String(order.id), 'razorpay', razorpay_payment_id);

    if (!result.success) {
      logServer('error', 'Razorpay payment verified but order fulfillment failed', {
        order_id: String(order.id),
      });
      await flushServerLogs();
      return NextResponse.json(
        { error: 'Payment received but fulfillment is pending. Contact support with your payment ID.' },
        { status: 500 }
      );
    }

    await captureServerEvent({
      distinctId: order.user_id ? String(order.user_id) : undefined,
      event: 'payment_completed',
      properties: { order_id: String(order.id), payment_method: 'razorpay' },
    });

    logServer('info', 'Razorpay payment verified and order fulfilled', { order_id: String(order.id) });
    await flushServerLogs();

    return NextResponse.json({
      success: true,
      message: result.message || 'Payment verified and service provisioned',
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Razorpay Verification Error:', msg);
    return NextResponse.json(
      { error: 'Payment verification failed. Contact support.' },
      { status: 500 }
    );
  }
}
