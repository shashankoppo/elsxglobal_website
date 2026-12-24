export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { fulfillOrder } from '@/lib/billing/orderFulfillment';
import { getRazorpayCredentials } from '@/lib/billing/paymentSettings';
import { pgFindOneByColumn } from '@/lib/db/pgFallback';
import { amountsMatch, inrToPaise } from '@/lib/billing/paymentAmount';
import { fetchRazorpayPayment } from '@/lib/payments/razorpayPayment';
import { createServerClient } from '@/lib/supabase/server';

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

    const session = createServerClient();
    const {
      data: { user },
      error: userErr,
    } = await session.auth.getUser();
    if (userErr || !user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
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
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    let order: Record<string, unknown> | null = null;
    try {
      const { data: oData, error: orderErr } = await supabaseAdmin
        .from('hosting_orders')
        .select('id, user_id, status, razorpay_order_id, total')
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

    if (String(order.user_id || '') !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!order.razorpay_order_id) {
      return NextResponse.json({ error: 'Order has no Razorpay transaction associated' }, { status: 400 });
    }
    if (order.razorpay_order_id !== razorpay_order_id) {
      return NextResponse.json({ error: 'Order transaction mismatch' }, { status: 400 });
    }

    const payment = await fetchRazorpayPayment(String(razorpay_payment_id));
    if (!payment || payment.order_id !== razorpay_order_id) {
      return NextResponse.json({ error: 'Payment could not be confirmed with the gateway.' }, { status: 409 });
    }
    if (!['captured', 'authorized'].includes(payment.status)) {
      return NextResponse.json({ error: 'Payment is not captured.' }, { status: 409 });
    }
    const expectedPaise = inrToPaise(order.total);
    if (!amountsMatch(payment.amount, expectedPaise)) {
      console.error('[razorpay/verify] amount mismatch', {
        orderId: order.id,
        paid: payment.amount,
        expected: expectedPaise,
      });
      return NextResponse.json({ error: 'Paid amount does not match the order.' }, { status: 409 });
    }

    const orderStatus = String(order.status || '');
    if (['completed', 'paid', 'active', 'provisioning'].includes(orderStatus)) {
      return NextResponse.json({ success: true, message: 'Order already fulfilled' });
    }

    const result = await fulfillOrder(String(order.id), 'razorpay', razorpay_payment_id);

    if (!result.success) {
      if (result.failClosed) {
        return NextResponse.json(
          { error: 'Payment received but claim path is temporarily unavailable. Retry shortly.' },
          { status: 503 }
        );
      }
      return NextResponse.json(
        { error: 'Payment received but fulfillment is pending. Contact support with your payment ID.' },
        { status: 500 }
      );
    }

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
