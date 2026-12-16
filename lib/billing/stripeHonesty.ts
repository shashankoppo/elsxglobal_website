/**
 * Stripe MoR capability — charge path implemented via lib/payments/providers/stripe.
 * Checkout still requires admin enable + secret key (never silent).
 */

import type { PaymentSettingsRow } from '@/lib/billing/paymentSettings';

export type StripeCapability = {
  configured: boolean;
  enabledFlag: boolean;
  chargePathImplemented: true;
  available: boolean;
  message: string;
};

export function getStripeCapability(row: PaymentSettingsRow | null): StripeCapability {
  const secret = String(row?.stripe_secret_key || process.env.STRIPE_SECRET_KEY || '').trim();
  const configured = Boolean(
    row?.stripe_publishable_key && (secret.startsWith('sk_') || row?.stripe_secret_key)
  );
  const enabledFlag =
    Boolean(row?.stripe_enabled) || process.env.STRIPE_CHECKOUT_ENABLED === '1';
  const available = enabledFlag && secret.startsWith('sk_');
  return {
    configured,
    enabledFlag,
    chargePathImplemented: true,
    available,
    message: available
      ? 'Stripe INR PaymentIntent checkout is available.'
      : enabledFlag
        ? 'Stripe enabled but secret key missing — Razorpay remains primary.'
        : 'Stripe MoR optional. Enable in admin + sk_ key to offer alongside Razorpay (INR settlement).',
  };
}

export function isStripeCheckoutAvailable(row?: PaymentSettingsRow | null): boolean {
  return getStripeCapability(row || null).available;
}
