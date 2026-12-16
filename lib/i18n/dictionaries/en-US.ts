import type { Dictionary } from '@/lib/i18n/dictionaries/en-IN';
import { enIN } from '@/lib/i18n/dictionaries/en-IN';

/** US English overrides — no fake USD settlement. */
export const enUS: Dictionary = {
  ...enIN,
  checkout: {
    ...enIN.checkout,
    billingCountry: 'Billing country',
    settlementNote:
      'Charges settle in INR. Indicative USD is display-only. Enable Stripe INR in admin for an alternate processor.',
    gstinOptional: 'GSTIN (optional · India B2B)',
  },
  pricing: {
    ...enIN.pricing,
    indicativeFx: 'Indicative foreign amount — not charged. Settled in INR.',
  },
};
