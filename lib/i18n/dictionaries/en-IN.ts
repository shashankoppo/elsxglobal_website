/** English (India) product dictionary — extend keys; do not invent other locales until translated. */
export const enIN = {
  brand: {
    company: 'ELSxGlobal',
    platform: 'VaultHost',
  },
  checkout: {
    billingCountry: 'Billing country',
    settlementNote:
      'Settlement is always INR via Razorpay. Non-India buyers get export-of-services tax (0% GST). Card FX is on your issuer.',
    deployIndiaOnly: 'Server Location (India GA)',
    internationalQuote: 'Dubai / Singapore / EU / US regions are quote-only until nodes are live.',
    gstinOptional: 'GSTIN (optional · B2B)',
  },
  pricing: {
    indicativeFx: 'Indicative foreign amount — not charged. Settled in INR.',
    chargedInInr: 'charged in INR',
  },
  org: {
    budgetTitle: 'Monthly usage budget',
    budgetHint:
      'Alert owners when metered usage crosses the threshold. Soft-block of creates is optional.',
  },
  intl: {
    exportTax: 'Export of services (0% GST)',
    indiaGst: 'India GST 18%',
  },
} as const;

export type Dictionary = typeof enIN;
