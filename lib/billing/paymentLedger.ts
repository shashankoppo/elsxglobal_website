/**
 * Durable payment ledger for admin Payments and billing desks.
 * Successful Razorpay, wallet, coupon, and payment-link captures must land here.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export type PaymentLedgerInput = {
  orderId?: string | null;
  invoiceId?: string | null;
  userId?: string | null;
  customerEmail?: string | null;
  amountInr: number;
  gateway: string;
  gatewayTransactionId?: string | null;
  status?: string;
  notes?: string | null;
  metadata?: Record<string, unknown>;
};

function money(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

export async function recordCapturedPayment(
  admin: SupabaseClient,
  input: PaymentLedgerInput,
): Promise<boolean> {
  const amount = money(Number(input.amountInr) || 0);
  const gatewayTxn = String(input.gatewayTransactionId || '').trim() || null;
  const orderId = input.orderId ? String(input.orderId) : null;
  const status = input.status || 'captured';

  try {
    if (gatewayTxn) {
      const existing = await admin
        .from('payment_transactions')
        .select('id')
        .eq('gateway_transaction_id', gatewayTxn)
        .eq('status', status)
        .limit(1)
        .maybeSingle();
      if (existing.data?.id) return true;
    } else if (orderId) {
      const existing = await admin
        .from('payment_transactions')
        .select('id')
        .eq('order_id', orderId)
        .eq('status', status)
        .eq('gateway', input.gateway)
        .limit(1)
        .maybeSingle();
      if (existing.data?.id) return true;
    }

    const payload = {
      order_id: orderId,
      user_id: input.userId || null,
      customer_email: input.customerEmail || null,
      amount,
      amount_paise: Math.round(amount * 100),
      currency: 'INR',
      gateway: input.gateway,
      gateway_transaction_id: gatewayTxn,
      status,
      notes: input.notes || null,
      metadata: {
        ...(input.metadata || {}),
        invoice_id: input.invoiceId || null,
      },
    };

    const inserted = await admin.from('payment_transactions').insert(payload);
    if (inserted.error) {
      console.warn('[paymentLedger] payment_transactions insert skipped:', inserted.error.message);
    }

    if (orderId && input.userId) {
      await admin.from('transactions').insert({
        order_id: orderId,
        user_id: input.userId,
        amount,
        currency: 'INR',
        gateway: input.gateway,
        gateway_transaction_id: gatewayTxn,
        status,
        metadata: payload.metadata,
      }).then(({ error }) => {
        if (error) console.warn('[paymentLedger] transactions insert skipped:', error.message);
      });
    }
    return !inserted.error;
  } catch (err) {
    console.warn('[paymentLedger]', err instanceof Error ? err.message : err);
    return false;
  }
}
