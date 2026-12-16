import type { PaymentProvider, PaymentProviderId } from '@/lib/payments/providers/types';
import { razorpayProvider } from '@/lib/payments/providers/razorpay';
import { stripeProvider } from '@/lib/payments/providers/stripe';

const PROVIDERS: Record<PaymentProviderId, PaymentProvider | undefined> = {
  razorpay: razorpayProvider,
  stripe: stripeProvider,
  upi: undefined,
  bank: undefined,
};

export function getPaymentProvider(id: PaymentProviderId): PaymentProvider | undefined {
  return PROVIDERS[id];
}

export async function listAvailablePaymentProviders(): Promise<
  Array<{ id: PaymentProviderId; displayName: string; available: boolean }>
> {
  const ids: PaymentProviderId[] = ['razorpay', 'stripe'];
  const out = [];
  for (const id of ids) {
    const p = PROVIDERS[id];
    if (!p) continue;
    out.push({
      id,
      displayName: p.displayName,
      available: await p.isAvailable().catch(() => false),
    });
  }
  return out;
}

/** Prefer Razorpay; Stripe only when explicitly available. */
export async function resolveCheckoutProvider(
  preferred?: string | null
): Promise<PaymentProvider> {
  const want = String(preferred || 'razorpay').toLowerCase() as PaymentProviderId;
  if (want === 'stripe') {
    if (await stripeProvider.isAvailable()) return stripeProvider;
    throw new Error('Stripe checkout is not enabled or keys are missing');
  }
  if (!(await razorpayProvider.isAvailable())) {
    throw new Error('Razorpay is not configured');
  }
  return razorpayProvider;
}
