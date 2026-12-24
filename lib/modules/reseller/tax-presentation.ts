/**
 * Honest INR / tax presentation for the reseller office.
 * Does not invent multi-currency settlement, foreign VAT remittance, or bank payouts.
 */

import type { ResellerAccount, ResellerCommercePresentation } from './types';

export function formatInrFromPaise(paise: number): string {
  return `₹${(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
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
      ? 'India reseller records require GSTIN. India invoices use GST 18%.'
      : 'This jurisdiction stores a local tax identity. Platform settlement remains INR. Foreign VAT remittance is not shipped.',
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
    gstRate: indiaGst ? 0.18 : 0,
    invoiceNote: indiaGst
      ? 'India B2B records keep GSTIN on the reseller row. Customer invoices follow the buyer tax profile.'
      : 'Export of services — 0% GST on invoice. Settled in INR. Foreign VAT remittance is not shipped.',
    limits,
  };
}
