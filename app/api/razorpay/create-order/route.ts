export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { createClient } from '@/lib/supabase/resilientClient';
import { getRazorpayCredentials } from '@/lib/billing/paymentSettings';
import {
  pgFindOneByColumn,
  pgUpdateWhere,
} from '@/lib/db/pgFallback';

export async function POST(req: Request) {
  try {
    const { consumeRateLimit, clientIpFromHeaders, PAYMENT_RATE_LIMIT } = await import('@/lib/http/rateLimit');
    const { loadEffectiveAccessRatesFromPg, assertWithinUsageCap } = await import('@/lib/access/rates');

    const { orderId, receipt } = await req.json();
    // Settlement is always INR — ignore client currency (international cards FX on issuer side).
    const currency = 'INR';

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID is required' }, { status: 400 });
    }

    const supabaseUrl =
      process.env.SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      'http://api-gw:8000';
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY || '';

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    });

    // Owner check — never mint Razorpay orders for another user's cart
    const { createServerClient } = await import('@/lib/supabase/server');
    const userClient = createServerClient();
    const {
      data: { user },
      error: userErr,
    } = await userClient.auth.getUser();
    if (userErr || !user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    // Fetch order total from DB (with direct PG fallback) — NEVER trust client-provided amount
    let dbOrder: Record<string, unknown> | null = null;
    try {
      const { data, error: orderError } = await supabaseAdmin
        .from('hosting_orders')
        .select('id, total, status, razorpay_order_id, user_id')
        .eq('id', orderId)
        .maybeSingle();
      if (!orderError && data) dbOrder = data as Record<string, unknown>;
    } catch {
      /* fall through */
    }
    if (!dbOrder) {
      dbOrder = (await pgFindOneByColumn('hosting_orders', 'id', orderId).catch(() => null)) as Record<
        string,
        unknown
      > | null;
    }

    if (!dbOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const { callerMayBillOwner } = await import('@/lib/portal/serviceAccess');
    if (!(await callerMayBillOwner(userClient, user.id, String(dbOrder.user_id || '')))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const rates = await loadEffectiveAccessRatesFromPg({
      userId: user.id,
      role: typeof user.app_metadata?.role === 'string' ? user.app_metadata.role : null,
    });
    const limited = consumeRateLimit(
      `razorpay-create:${user.id}:${clientIpFromHeaders(req.headers)}`,
      { limit: rates.paymentRpm || PAYMENT_RATE_LIMIT.limit, windowMs: PAYMENT_RATE_LIMIT.windowMs }
    );
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many payment attempts. Retry shortly.' },
        { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
      );
    }
    const usageCap = await assertWithinUsageCap(user.id);
    if (!usageCap.ok) {
      return NextResponse.json({ error: usageCap.error }, { status: 429 });
    }

    const status = String(dbOrder.status || '');
    if (status === 'paid' || status === 'provisioning' || status === 'active') {
      return NextResponse.json({ error: 'Order is already paid' }, { status: 400 });
    }
    if (status === 'pending_verification') {
      return NextResponse.json(
        { error: 'This order already has a payment proof waiting for staff review.' },
        { status: 409 },
      );
    }
    const { PAYABLE_ORDER_STATUSES, startPaymentAttempt } = await import('@/lib/billing/paymentAttempts');
    if (!(PAYABLE_ORDER_STATUSES as readonly string[]).includes(status)) {
      return NextResponse.json({ error: 'This order is closed. Start a new checkout.' }, { status: 409 });
    }
    const markAttempt = () => startPaymentAttempt(String(orderId), 'razorpay').catch((e: unknown) => {
      console.error('[razorpay/create-order] attempt status', e instanceof Error ? e.message : 'unknown');
    });

    const amountInr = Number(dbOrder.total);
    if (!amountInr || amountInr <= 0) {
      return NextResponse.json({ error: 'Invalid order amount' }, { status: 400 });
    }

    const amountPaise = Math.round(amountInr * 100);

    const creds = await getRazorpayCredentials();
    if (!creds.enabled || !creds.keyId || !creds.keySecret) {
      return NextResponse.json(
        { error: 'Online card payments are not available right now. Try another method or contact support.' },
        { status: 503 }
      );
    }
    if (!creds.modeMatchesKey) {
      console.error('[razorpay/create-order] mode/key mismatch', {
        mode: creds.mode,
        keyPrefix: creds.keyId.slice(0, 9),
        source: creds.source,
      });
      return NextResponse.json(
        { error: 'Payment gateway misconfigured. Contact support.' },
        { status: 500 }
      );
    }

    // Idempotent re-entry: reuse existing Razorpay order when present
    const existingRzpId = typeof dbOrder.razorpay_order_id === 'string' ? dbOrder.razorpay_order_id : '';
    if (existingRzpId.startsWith('order_')) {
      await markAttempt();
      return NextResponse.json({
        id: existingRzpId,
        amount: amountPaise,
        currency,
        key_id: creds.keyId,
        reused: true,
      });
    }

    const instance = new Razorpay({
      key_id: creds.keyId,
      key_secret: creds.keySecret,
    });

    const order = await instance.orders.create({
      amount: amountPaise,
      currency,
      receipt: receipt || crypto.randomBytes(10).toString('hex'),
    });

    if (!order?.id) {
      return NextResponse.json({ error: 'Unable to start payment. Contact support.' }, { status: 500 });
    }

    const { error: updateErr } = await supabaseAdmin
      .from('hosting_orders')
      .update({ razorpay_order_id: order.id })
      .eq('id', orderId);
    if (updateErr) {
      await pgUpdateWhere('hosting_orders', { razorpay_order_id: order.id }, 'id', orderId).catch(() => {});
    }
    const { data: persisted } = await supabaseAdmin
      .from('hosting_orders')
      .select('razorpay_order_id')
      .eq('id', orderId)
      .maybeSingle();
    if (String(persisted?.razorpay_order_id || '') !== String(order.id)) {
      return NextResponse.json({ error: 'Unable to start payment. Contact support.' }, { status: 503 });
    }
    await markAttempt();

    return NextResponse.json({
      id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id: creds.keyId,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('Razorpay Order Creation Error:', msg);
    return NextResponse.json(
      { error: 'Unable to start payment. Contact support.' },
      { status: 500 }
    );
  }
}
