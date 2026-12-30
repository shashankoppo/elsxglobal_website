export const dynamic = 'force-dynamic';

/**
 * POST /api/payments/create-charge
 * Provider-agnostic charge create (razorpay | stripe).
 * Books stay INR. Razorpay charges INR paise. Stripe charges the buyer currency.
 */

import { NextResponse } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { resolveCheckoutProvider } from '@/lib/payments';

export async function POST(request: Request) {
  const supabase = createUserScopedClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    order_id?: string;
    invoice_id?: string;
    provider?: string;
    wallet_topup_paise?: number;
    owner_user_id?: string;
  };
  const orderId = String(body.order_id || '').trim();
  const invoiceId = String(body.invoice_id || '').trim();
  const topupPaise = Math.round(Number(body.wallet_topup_paise || 0));
  if (!orderId && !invoiceId && topupPaise <= 0) {
    return NextResponse.json({ error: 'order_id, invoice_id, or wallet_topup_paise required' }, { status: 400 });
  }

  try {
    const admin = createServiceClient();
    if (topupPaise > 0) {
      const ownerUserId = String(body.owner_user_id || auth.user.id).trim() || auth.user.id;
      const { callerMayBillOwner } = await import('@/lib/portal/serviceAccess');
      if (!(await callerMayBillOwner(supabase, auth.user.id, ownerUserId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { createWalletTopupCharge } = await import('@/lib/billing/walletTopup');
      const created = await createWalletTopupCharge(admin, {
        walletUserId: ownerUserId,
        payerUserId: auth.user.id,
        amountPaise: topupPaise,
        customerEmail: auth.user.email || null,
      });
      if (!created.ok) return NextResponse.json({ error: created.error }, { status: created.status });
      return NextResponse.json({
        ok: true,
        topupId: created.topupId,
        id: created.razorpayOrderId,
        amount: created.amount,
        currency: created.currency,
        key_id: created.keyId,
      });
    }
    if (invoiceId) {
      const { data: invoice } = await admin
        .from('hosting_invoices')
        .select('id, user_id, total, status')
        .eq('id', invoiceId)
        .maybeSingle();
      if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      const { callerMayBillOwner } = await import('@/lib/portal/serviceAccess');
      if (!(await callerMayBillOwner(supabase, auth.user.id, String(invoice.user_id || '')))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (String(invoice.status) === 'paid') {
        return NextResponse.json({ error: 'Invoice already paid' }, { status: 409 });
      }
      const { collectPendingInvoice } = await import('@/lib/billing/collectInvoice');
      const collected = await collectPendingInvoice(admin, {
        id: String(invoice.id),
        user_id: String(invoice.user_id),
        total: Number(invoice.total || 0),
        user_email: auth.user.email || null,
      });
      if (collected.collected) {
        return NextResponse.json({ ok: true, collected: true, method: collected.method });
      }
      if (collected.shortUrl) {
        return NextResponse.json({ ok: true, collected: false, shortUrl: collected.shortUrl });
      }
      return NextResponse.json({ error: 'Payment link could not be created' }, { status: 502 });
    }
    if (!orderId) return NextResponse.json({ error: 'order_id required' }, { status: 400 });
    let order: Record<string, unknown> | null = null;
    const full = await admin
      .from('hosting_orders')
      .select('id, user_id, plan_id, total, status, currency, charge_currency, charge_amount_minor, billing_country')
      .eq('id', orderId)
      .maybeSingle();
    if (!full.error && full.data) {
      order = full.data as Record<string, unknown>;
    } else {
      const fallback = await admin
        .from('hosting_orders')
        .select('id, user_id, total, status, currency')
        .eq('id', orderId)
        .maybeSingle();
      if (fallback.error || !fallback.data) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 });
      }
      order = fallback.data as Record<string, unknown>;
    }
    const { callerMayBillOwner } = await import('@/lib/portal/serviceAccess');
    if (!(await callerMayBillOwner(supabase, auth.user.id, String(order.user_id || '')))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const st = String(order.status || '');
    if (['paid', 'provisioning', 'active', 'completed'].includes(st)) {
      return NextResponse.json({ error: 'Order already paid' }, { status: 409 });
    }
    if (st === 'pending_verification') {
      return NextResponse.json(
        { error: 'This order already has a payment proof waiting for staff review.' },
        { status: 409 },
      );
    }
    const { PAYABLE_ORDER_STATUSES, startPaymentAttempt } = await import('@/lib/billing/paymentAttempts');
    if (!(PAYABLE_ORDER_STATUSES as readonly string[]).includes(st)) {
      return NextResponse.json({ error: 'This order is closed. Start a new checkout.' }, { status: 409 });
    }

    const { consumeRateLimit, clientIpFromHeaders, PAYMENT_RATE_LIMIT } = await import('@/lib/http/rateLimit');
    const { loadEffectiveAccessRatesFromPg, assertWithinUsageCap } = await import('@/lib/access/rates');
    const rates = await loadEffectiveAccessRatesFromPg({
      userId: auth.user.id,
      role: typeof auth.user.app_metadata?.role === 'string' ? auth.user.app_metadata.role : null,
    });
    const usageCap = await assertWithinUsageCap(auth.user.id);
    if (!usageCap.ok) {
      return NextResponse.json({ error: usageCap.error }, { status: 429 });
    }
    const limited = consumeRateLimit(
      `create-charge:${clientIpFromHeaders(request.headers)}`,
      { limit: rates.paymentRpm || PAYMENT_RATE_LIMIT.limit, windowMs: PAYMENT_RATE_LIMIT.windowMs }
    );
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many payment attempts. Retry shortly.' },
        { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
      );
    }

    const amountInPaise = Math.round(Number(order.total || 0) * 100);
    const provider = await resolveCheckoutProvider(body.provider);
    const { chargeCurrencyForCountry } = await import('@/lib/billing/countryTaxRegistry');
    const chargeCurrency =
      provider.id === 'stripe'
        ? String(order.charge_currency || chargeCurrencyForCountry(String(order.billing_country || 'IN'))).toUpperCase()
        : 'INR';
    let lockedMinor = Number(order.charge_amount_minor || 0);
    if (provider.id === 'stripe' && lockedMinor <= 0) {
      try {
        const { convertInrToChargeCurrency } = await import('@/lib/billing/fxConvert');
        const { inrPerUnitForCharge } = await import('@/lib/billing/fxLive');
        const live = chargeCurrency === 'INR' ? null : await inrPerUnitForCharge(chargeCurrency);
        const quote = convertInrToChargeCurrency(
          Number(order.total || 0),
          chargeCurrency,
          live
            ? { inrPerUnit: live.rate, asOf: live.asOf, status: live.status === 'identity' ? 'live' : live.status }
            : undefined
        );
        lockedMinor = quote.chargeAmountMinor;
        await admin
          .from('hosting_orders')
          .update({
            charge_currency: quote.chargeCurrency,
            charge_amount_minor: quote.chargeAmountMinor,
          })
          .eq('id', orderId);
      } catch {
        return NextResponse.json(
          { error: 'A fresh exchange rate is required before charging this order.' },
          { status: 503 }
        );
      }
    }
    const site = String(process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://www.elsxglobal.com').replace(/\/$/, '');
    const back = `${site}/vaulthost/checkout/?plan=${encodeURIComponent(String(order.plan_id || ''))}&order_id=${encodeURIComponent(orderId)}`;
    const charge = await provider.createCharge({
      orderId,
      successUrl: `${back}&stripe=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${back}&stripe=cancel`,
      amountPaise: amountInPaise,
      currency: chargeCurrency,
      amountMinor: provider.id === 'stripe' ? lockedMinor : amountInPaise,
      customerEmail: auth.user.email,
      metadata: { user_id: auth.user.id },
    });

    const patch: Record<string, unknown> = {
      payment_provider: charge.provider,
      updated_at: new Date().toISOString(),
    };
    if (charge.provider === 'razorpay') {
      patch.razorpay_order_id = charge.externalId;
      patch.transaction_id = charge.externalId;
    }
    if (charge.provider === 'stripe') {
      patch.stripe_payment_intent_id = charge.externalId;
    }
    await admin.from('hosting_orders').update(patch).eq('id', orderId);
    if (charge.provider === 'stripe' || charge.provider === 'razorpay') {
      await startPaymentAttempt(orderId, charge.provider).catch(() => undefined);
    }

    return NextResponse.json({
      data: {
        provider: charge.provider,
        external_id: charge.externalId,
        amount_paise: charge.amountPaise,
        amount_minor: charge.amountMinor ?? charge.amountPaise,
        currency: charge.currency,
        client: charge.client,
      },
      error: null,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Charge create failed';
    console.error('[payments/create-charge]', msg);
    if (/not configured|not enabled|Unsupported checkout/i.test(msg)) {
      return NextResponse.json({ error: 'That payment method is not available. Choose another method or contact support.' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Unable to create payment. Contact support.' }, { status: 500 });
  }
}
