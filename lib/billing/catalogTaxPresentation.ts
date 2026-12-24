/**
 * Catalog / public pricing tax presentation.
 * Reuses checkoutTaxPresentation and taxProfiles — does not invent a second tax engine.
 * Catalog list prices stay registry INR paise. Books stay INR.
 * Charge currency and destination tax follow the buyer country at checkout.
 * Automated foreign remittance is not shipped.
 *
 * Missing billing country uses the documented checkout default IN.
 * Non-India buyers use the destination tax snapshot for that country.
 * India GST is the India tax profile, not a rate that applies to every buyer.
 */

import {
  CHECKOUT_DEFAULT_COUNTRY,
  presentCheckoutTax,
  type CheckoutTaxInput,
  type CheckoutTaxPresentation,
} from '@/lib/billing/checkoutTaxPresentation';
import { TAX_PROFILES } from '@/lib/billing/taxProfiles';

export { CHECKOUT_DEFAULT_COUNTRY };

export const CATALOG_TAX_STAT_LABEL = 'Tax follows buyer country';

export const CATALOG_TAX_CARD_NOTE = 'Tax follows buyer country at checkout';

export const CATALOG_TAX_NOTE =
  'List prices are registry INR paise. Tax at checkout follows the buyer billing country. India buyers use the India GST profile. Non-India buyers use the destination VAT, GST, or sales-tax snapshot for that country. Missing billing country uses the checkout default IN. Books stay INR. Charge currency follows the buyer country. Automated foreign remittance is not shipped.';

export function presentCatalogTax(input: CheckoutTaxInput = {}): CheckoutTaxPresentation {
  return presentCheckoutTax(input);
}

/** Integer paise of list price plus the buyer-country tax profile. Missing country uses IN. */
export function catalogPriceWithBuyerTaxPaise(
  listPricePaise: number,
  billingCountry?: string | null
): number {
  if (!Number.isFinite(listPricePaise) || listPricePaise <= 0) return 0;
  const presentation = presentCatalogTax({ billingCountry });
  return Math.round(listPricePaise * (1 + presentation.taxRate));
}

export function indiaCatalogGstLabel(): string {
  return TAX_PROFILES.IN_B2C.label;
}

export function exportCatalogGstLabel(): string {
  return TAX_PROFILES.EXPORT_SERVICES.label;
}
