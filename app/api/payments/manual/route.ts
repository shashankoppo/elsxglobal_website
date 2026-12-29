export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { callerMayBillOwner } from '@/lib/portal/serviceAccess';
import { isPayableOrder, loadOrder, MANUAL_PAYMENT_METHODS, submitManualPayment } from '@/lib/billing/paymentAttempts';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return fail('Authentication required', 401);

    const { orderId, paymentMethod, proofUrl } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (!orderId || !paymentMethod) return fail('Missing parameters', 400);
    if (!(MANUAL_PAYMENT_METHODS as readonly string[]).includes(String(paymentMethod))) {
      return fail('Choose UPI or bank transfer for a manual payment.', 400);
    }
    if (!proofUrl || typeof proofUrl !== 'string' || !proofUrl.trim()) return fail('Payment proof is required', 400);

    const order = await loadOrder(String(orderId));
    if (!order) return fail('Order not found', 404);
    if (!(await callerMayBillOwner(auth.supabase, auth.userId, String(order.user_id || '')))) {
      return fail('You do not have permission to modify this order', 403);
    }
    if (!isPayableOrder(order)) return fail('This order is no longer waiting for payment.', 409);
    if (!(await submitManualPayment(order, String(paymentMethod), proofUrl))) {
      return fail('Upload the payment proof again for this order.', 409);
    }
    return NextResponse.json({ success: true, message: 'Payment submitted for verification' });
  } catch (error) {
    console.error('Manual Payment Error:', error instanceof Error ? error.message : 'unknown');
    return fail('Unable to submit payment proof', 500);
  }
}
