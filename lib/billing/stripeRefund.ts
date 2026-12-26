/**
 * Stripe refund helper (server-only). Fail closed when Stripe is not configured
 * or the payment intent cannot be refunded. Never reports success without a refund id.
 */

import { loadPaymentSettingsRow } from '@/lib/billing/paymentSettings';

export type StripeRefundResult =
  | { ok: true; refundId: string }
  | { ok: false; error: string };

export async function createStripeRefund(opts: {
  paymentIntentId: string;
  amountMinor?: number | null;
}): Promise<StripeRefundResult> {
  const pi = String(opts.paymentIntentId || '').trim();
  if (!pi.startsWith('pi_')) {
    return { ok: false, error: 'Invalid Stripe payment reference' };
  }
  const row = await loadPaymentSettingsRow();
  const secret = String(row?.stripe_secret_key || process.env.STRIPE_SECRET_KEY || '').trim();
  if (!secret.startsWith('sk_')) {
    return { ok: false, error: 'Stripe is not configured for refunds' };
  }

  const body = new URLSearchParams();
  body.set('payment_intent', pi);
  if (opts.amountMinor && opts.amountMinor > 0) {
    body.set('amount', String(Math.round(opts.amountMinor)));
  }

  try {
    const res = await fetch('https://api.stripe.com/v1/refunds', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!res.ok || !json.id) {
      return { ok: false, error: 'Stripe refund could not be completed' };
    }
    return { ok: true, refundId: json.id };
  } catch {
    return { ok: false, error: 'Stripe refund could not be completed' };
  }
}
