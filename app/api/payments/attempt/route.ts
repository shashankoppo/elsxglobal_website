export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { callerMayBillOwner } from '@/lib/portal/serviceAccess';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import { endPaymentAttempt, isPayableOrder, loadOrder } from '@/lib/billing/paymentAttempts';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Records a cancelled or failed checkout payment attempt on an unpaid order. */
export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return fail('Authentication required', 401);
  if (!consumeRateLimit(`payment-attempt:${auth.userId}`, { limit: 20, windowMs: 60_000 }).ok) {
    return fail('Too many requests. Retry shortly.', 429);
  }
  try {
    const body = (await req.json().catch(() => ({}))) as { orderId?: unknown; outcome?: unknown; reason?: unknown };
    const outcome = body.outcome === 'failed' ? 'failed' : body.outcome === 'cancelled' ? 'cancelled' : null;
    if (!outcome) return fail('Unknown payment outcome.', 400);
    const order = await loadOrder(String(body.orderId || ''));
    if (!order) return fail('Order not found', 404);
    if (!(await callerMayBillOwner(auth.supabase, auth.userId, String(order.user_id)))) return fail('Forbidden', 403);
    if (!isPayableOrder(order)) return NextResponse.json({ success: true, status: order.status, changed: false });
    const status = await endPaymentAttempt(order, outcome, String(body.reason || ''), auth.userId);
    return NextResponse.json({ success: true, status: status || order.status, changed: Boolean(status) });
  } catch (e) {
    console.error('[payments/attempt]', e instanceof Error ? e.message : 'unknown');
    return fail('Payment status could not be updated.', 500);
  }
}
