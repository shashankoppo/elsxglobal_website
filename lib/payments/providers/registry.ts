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

/**
 * Prefer Razorpay when the caller does not name a provider.
 * Stripe is used when requested and available. A named provider that is
 * not configured fails; checkout does not silently switch processors.
 */
export async function resolveCheckoutProvider(
  preferred?: string | null
): Promise<PaymentProvider> {
  const requested = String(preferred || '').trim().toLowerCase();
  if (requested === 'stripe') {
    if (await stripeProvider.isAvailable()) return stripeProvider;
    throw new Error('Stripe checkout is not enabled or keys are missing');
  }
  if (requested === 'razorpay' || !requested) {
    if (await razorpayProvider.isAvailable()) return razorpayProvider;
    if (!requested && (await stripeProvider.isAvailable())) return stripeProvider;
    throw new Error(requested === 'razorpay' ? 'Razorpay is not configured' : 'No checkout payment provider is configured');
  }
  throw new Error('Unsupported checkout payment provider');
}
