# International systems

**Status:** shipped (India-first settlement + international customer/partner capability)  
**Date:** 2026-12-16

## Rules (binding)

1. **Settlement currency = INR** always (Razorpay). International cards may convert on the issuer side.
2. **Indicative FX** (USD/AED/EUR/GBP/SGD) is display-only — never charged.
3. **Tax profiles:** `IN_B2C` / `IN_B2B` (18% GST) · `EXPORT_SERVICES` (0% GST for non-IN billing country).
4. **Deploy regions:** India GA self-serve; Dubai advisory; Singapore/EU/US roadmap (quote).
5. **Locale:** English product copy; `en-IN` number/date defaults (`lib/i18n/format.ts`).

## Code map

| Concern | Path |
|---------|------|
| Format | `lib/i18n/format.ts` |
| FX display | `lib/billing/fxRates.ts` |
| Tax profiles | `lib/billing/taxProfiles.ts` |
| Deploy regions | `lib/international/deploy-regions.ts` |
| Checkout | `checkoutSchema` + `/api/checkout/create` + checkout UI |
| Razorpay lock | `/api/razorpay/create-order` forces `currency: 'INR'` |
| Offices | `lib/locations/registry.ts` (+ Dubai, Singapore advisory) |

## Not in scope (yet)

- Multi-currency Razorpay settlement / Stripe MoR
- UAE VAT / EU VAT remittance engines
- Translated UI packs
- Fake “Singapore DC operational” without `infrastructure_nodes`
