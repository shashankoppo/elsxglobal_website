/**
 * Stripe adapter — multi-currency Checkout Sessions via REST (no SDK dependency).
 * Available only when keys exist and admin enables stripe_enabled.
 * Books stay INR. Charge currency follows the buyer country.
 */

import type { CreateChargeInput, CreateChargeResult, PaymentProvider } from '@/lib/payments/providers/types';
import { loadPaymentSettingsRow } from '@/lib/billing/paymentSettings';
import { currencyMinorFactor } from '@/lib/billing/fxConvert';

function formBody(data: Record<string, string>): string {
  return Object.entries(data)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

function siteUrl(): string {
  return String(
    process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://www.elsxglobal.com'
  ).replace(/\/$/, '');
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

    const currency = String(input.currency || 'INR').trim().toUpperCase() || 'INR';
    const factor = currencyMinorFactor(currency);
    const amountMinor =
      typeof input.amountMinor === 'number' && input.amountMinor > 0
        ? Math.round(input.amountMinor)
        : Math.round(input.amountPaise);
    if (amountMinor < (factor === 1 ? 50 : 50)) throw new Error('Amount too small');

    const successUrl =
      input.successUrl ||
      `${siteUrl()}/vaulthost/checkout/?stripe=success&order_id=${encodeURIComponent(input.orderId)}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl =
      input.cancelUrl ||
      `${siteUrl()}/vaulthost/checkout/?stripe=cancel&order_id=${encodeURIComponent(input.orderId)}`;

    const body = formBody({
      mode: 'payment',
      success_url: successUrl,
      cancel_url: cancelUrl,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(amountMinor),
      'line_items[0][price_data][product_data][name]': 'VaultHost order',
      'metadata[hosting_order_id]': input.orderId,
      'payment_intent_data[metadata][hosting_order_id]': input.orderId,
      ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
      ...Object.fromEntries(
        Object.entries(input.metadata || {}).map(([k, v]) => [`metadata[${k}]`, v])
      ),
    });

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    const json = (await res.json()) as {
      id?: string;
      url?: string;
      payment_intent?: string;
      error?: { message?: string };
    };
    if (!res.ok || !json.id || !json.url) {
      throw new Error(json.error?.message || 'Stripe Checkout Session create failed');
    }

    return {
      provider: 'stripe',
      externalId: json.payment_intent || json.id,
      amountPaise: Math.round(input.amountPaise),
      currency,
      amountMinor,
      client: {
        publishable_key: publishable,
        checkout_session_id: json.id,
        checkout_url: json.url,
        payment_intent_id: json.payment_intent || null,
        amount: amountMinor,
        currency,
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
