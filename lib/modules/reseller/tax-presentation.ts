/**
 * Honest INR / tax presentation for the reseller office.
 * Does not invent multi-currency settlement, foreign VAT remittance, or bank payouts.
 * Customer tax follows the buyer billing country via checkout tax profiles.
 */

import {
  presentCheckoutTax,
  type CheckoutTaxInput,
  type CheckoutTaxPresentation,
} from '@/lib/billing/checkoutTaxPresentation';
import type { ResellerAccount, ResellerCommercePresentation } from './types';

export function formatInrFromPaise(paise: number): string {
  return `₹${(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
}

/** Buyer-country tax preview for reseller-placed orders. Reuses VaultHost checkout profiles. */
export function presentResellerBuyerTax(input: CheckoutTaxInput = {}): CheckoutTaxPresentation {
  return presentCheckoutTax(input);
}

export function presentResellerCommerce(
  account: Pick<ResellerAccount, 'jurisdiction' | 'gst_number' | 'tax_id'>
): ResellerCommercePresentation {
  const jurisdiction = String(account.jurisdiction || 'IN').trim().toUpperCase() || 'IN';
  const indiaGst = jurisdiction === 'IN';
  const taxIdentity = indiaGst
    ? account.gst_number || null
    : account.tax_id || account.gst_number || null;
  const limits = [
    'Settlement currency is INR. Multi-currency wallets and FX conversion are not shipped.',
    'Customer checkout stays on VaultHost. Storefront prices are registry list prices plus the buyer tax profile.',
    'Staff record GST and TDS payouts with an optional UTR. Automatic bank transfer is not shipped.',
    indiaGst
      ? 'India reseller records require GSTIN. That GSTIN is the reseller tax identity. It does not set a flat GST rate on every customer invoice.'
      : 'This jurisdiction stores a local tax identity. Platform books remain INR. Automated foreign remittance is not shipped.',
    'Reseller-placed orders use the buyer billing country tax profile, same as VaultHost checkout. Missing billing country uses the checkout default of India. Settlement stays INR.',
  ];

  return {
    settlementCurrency: 'INR',
    settlementRail: 'Razorpay',
    jurisdiction,
    taxIdentityLabel: indiaGst ? 'GSTIN' : 'Local tax identity',
    taxIdentity,
    taxIdentityMissing: !taxIdentity,
    indiaGst,
    gstRate: 0,
    invoiceNote:
      'Customer invoices follow the buyer billing country tax profile. India buyers use India GST profiles. Non-India buyers use the destination VAT, GST, or sales-tax snapshot. Books stay INR. Automated foreign remittance is not shipped.',
    limits,
  };
}
