/**
 * Indicative FX for display only — NEVER used for Razorpay settlement.
 * Rates are INR per 1 unit of foreign currency (estimated snapshot).
 */

export type DisplayCurrency = 'USD' | 'AED' | 'EUR' | 'GBP' | 'SGD';

export type FxSnapshot = {
  asOf: string;
  status: 'estimated';
  /** INR per 1 foreign unit */
  inrPerUnit: Record<DisplayCurrency, number>;
};

/** Manual snapshot — update quarterly with claims/ops review. Not live FX. */
export const INDICATIVE_FX: FxSnapshot = {
  asOf: '2026-12-16',
  status: 'estimated',
  inrPerUnit: {
    USD: 84.5,
    AED: 23.0,
    EUR: 92.0,
    GBP: 107.0,
    SGD: 63.5,
  },
};

export function paiseToIndicative(
  amountPaise: number,
  currency: DisplayCurrency = 'USD',
  snapshot: FxSnapshot = INDICATIVE_FX
): { amount: number; currency: DisplayCurrency; label: string; asOf: string } {
  const inr = Number(amountPaise || 0) / 100;
  const rate = snapshot.inrPerUnit[currency] || snapshot.inrPerUnit.USD;
  const amount = rate > 0 ? Math.round((inr / rate) * 100) / 100 : 0;
  return {
    amount,
    currency,
    asOf: snapshot.asOf,
    label: `≈ ${currency} ${amount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} (indicative · not charged)`,
  };
}

export function inrToIndicativeLabel(
  amountInr: number,
  currency: DisplayCurrency = 'USD'
): string {
  return paiseToIndicative(Math.round(amountInr * 100), currency).label;
}
