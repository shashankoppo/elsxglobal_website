import type { CreateChargeInput, CreateChargeResult, PaymentProvider } from '@/lib/payments/providers/types';
import { getRazorpayCredentials } from '@/lib/billing/paymentSettings';

export const razorpayProvider: PaymentProvider = {
  id: 'razorpay',
  displayName: 'Razorpay',
  settlementCurrency: 'INR',

  async isAvailable() {
    const creds = await getRazorpayCredentials();
    return Boolean(creds.enabled && creds.keyId && creds.keySecret);
  },

  async createCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
    const creds = await getRazorpayCredentials();
    if (!creds.keyId || !creds.keySecret) {
      throw new Error('Razorpay not configured');
    }
    const amountPaise = Math.round(input.amountPaise);
    if (amountPaise < 100) throw new Error('Amount too small');

    const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: input.receipt || input.orderId.slice(0, 40),
        notes: {
          hosting_order_id: input.orderId,
          ...(input.metadata || {}),
        },
      }),
    });
    const json = (await res.json()) as { id?: string; error?: { description?: string } };
    if (!res.ok || !json.id) {
      throw new Error(json.error?.description || 'Razorpay order create failed');
    }
    return {
      provider: 'razorpay',
      externalId: json.id,
      amountPaise,
      currency: 'INR',
      client: {
        key_id: creds.keyId,
        razorpay_order_id: json.id,
        amount: amountPaise,
        currency: 'INR',
        mode: creds.mode,
      },
    };
  },
};
