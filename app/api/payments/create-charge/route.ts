export const dynamic = 'force-dynamic';

/**
 * POST /api/payments/create-charge
 * Provider-agnostic charge create (razorpay | stripe). Settlement always INR.
 * hosting_orders.total is stored in INR rupees → convert to paise for gateways.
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
    provider?: string;
  };
  const orderId = String(body.order_id || '').trim();
  if (!orderId) return NextResponse.json({ error: 'order_id required' }, { status: 400 });

  try {
    const admin = createServiceClient();
    const { data: order, error: oErr } = await admin
      .from('hosting_orders')
      .select('id, user_id, total, status, currency')
      .eq('id', orderId)
      .maybeSingle();
    if (oErr || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (String(order.user_id) !== auth.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const st = String(order.status || '');
    if (['paid', 'provisioning', 'active', 'completed'].includes(st)) {
      return NextResponse.json({ error: 'Order already paid' }, { status: 409 });
    }

    const amountInPaise = Math.round(Number(order.total || 0) * 100);
    const provider = await resolveCheckoutProvider(body.provider);
    const charge = await provider.createCharge({
      orderId,
      amountPaise: amountInPaise,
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

    return NextResponse.json({
      data: {
        provider: charge.provider,
        external_id: charge.externalId,
        amount_paise: charge.amountPaise,
        currency: charge.currency,
        client: charge.client,
      },
      error: null,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Charge create failed';
    console.error('[payments/create-charge]', msg);
    return NextResponse.json({ error: 'Unable to create payment. Contact support.' }, { status: 500 });
  }
}
