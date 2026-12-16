import type { Dictionary } from '@/lib/i18n/dictionaries/en-IN';
import { enIN } from '@/lib/i18n/dictionaries/en-IN';

/** British English overrides — settlement copy stays INR-honest. */
export const enGB: Dictionary = {
  ...enIN,
  checkout: {
    ...enIN.checkout,
    settlementNote:
      'Settlement is always INR via Razorpay (or Stripe INR when enabled). Card FX is on your issuer.',
    internationalQuote: 'Dubai / Singapore / EU / US regions are quote-only until nodes are live.',
  },
};
