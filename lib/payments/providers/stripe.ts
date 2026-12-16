/**
 * Stripe MoR adapter — INR PaymentIntents via REST (no SDK dependency).
 * Available only when keys exist and admin enables stripe_enabled.
 */

import type { CreateChargeInput, CreateChargeResult, PaymentProvider } from '@/lib/payments/providers/types';
import { loadPaymentSettingsRow } from '@/lib/billing/paymentSettings';

function formBody(data: Record<string, string>): string {
  return Object.entries(data)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

export const stripeProvider: PaymentProvider = {
  id: 'stripe',
  displayName: 'Stripe',
  settlementCurrency: 'INR',

  async isAvailable() {
    const row = await loadPaymentSettingsRow();
    const secret = String(row?.stripe_secret_key || process.env.STRIPE_SECRET_KEY || '').trim();
    const enabled = Boolean(row?.stripe_enabled) || process.env.STRIPE_CHECKOUT_ENABLED === '1';
    return Boolean(enabled && secret.startsWith('sk_'));
  },

  async createCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
    const row = await loadPaymentSettingsRow();
    const secret = String(row?.stripe_secret_key || process.env.STRIPE_SECRET_KEY || '').trim();
    const publishable = String(
      row?.stripe_publishable_key || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ''
    ).trim();
    if (!secret.startsWith('sk_')) throw new Error('Stripe secret not configured');

    const amountPaise = Math.round(input.amountPaise);
    if (amountPaise < 100) throw new Error('Amount too small');

    const body = formBody({
      amount: String(amountPaise),
      currency: 'inr',
      'automatic_payment_methods[enabled]': 'true',
      'metadata[hosting_order_id]': input.orderId,
      ...(input.customerEmail
        ? { receipt_email: input.customerEmail }
        : {}),
      ...Object.fromEntries(
        Object.entries(input.metadata || {}).map(([k, v]) => [`metadata[${k}]`, v])
      ),
    });

    const res = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    const json = (await res.json()) as {
      id?: string;
      client_secret?: string;
      error?: { message?: string };
    };
    if (!res.ok || !json.id || !json.client_secret) {
      throw new Error(json.error?.message || 'Stripe PaymentIntent create failed');
    }

    return {
      provider: 'stripe',
      externalId: json.id,
      amountPaise,
      currency: 'INR',
      client: {
        publishable_key: publishable,
        payment_intent_id: json.id,
        client_secret: json.client_secret,
        amount: amountPaise,
        currency: 'INR',
      },
    };
  },
};

export async function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): Promise<boolean> {
  if (!signatureHeader || !secret) return false;
  // Stripe-Signature: t=timestamp,v1=sig
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((p) => {
      const [k, v] = p.split('=');
      return [k.trim(), v?.trim() || ''];
    })
  );
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;

  const crypto = await import('crypto');
  const payload = `${t}.${rawBody}`;
  const expected = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(v1, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
