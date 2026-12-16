/**
 * Stripe MoR honesty gate — settings columns may exist; charge path does not.
 */

import type { PaymentSettingsRow } from '@/lib/billing/paymentSettings';

export type StripeCapability = {
  configured: boolean;
  enabledFlag: boolean;
  chargePathImplemented: false;
  message: string;
};

export function getStripeCapability(row: PaymentSettingsRow | null): StripeCapability {
  const configured = Boolean(
    row?.stripe_publishable_key && (row?.stripe_secret_key || row?.stripe_webhook_secret)
  );
  const enabledFlag = Boolean(row?.stripe_enabled);
  return {
    configured,
    enabledFlag,
    chargePathImplemented: false,
    message: enabledFlag
      ? 'Stripe is flagged enabled in settings but no charge API exists — payments stay on Razorpay INR until a MoR ships.'
      : 'Stripe MoR not implemented. Razorpay INR is the only settlement path.',
  };
}

/** Never allow Stripe to be treated as a live checkout method. */
export function isStripeCheckoutAvailable(_row?: PaymentSettingsRow | null): boolean {
  return false;
}
