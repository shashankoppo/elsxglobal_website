/**
 * Payment amount guards — fail closed on mismatch.
 * Razorpay amounts are INR paise. Stripe amounts are charge-currency minor units.
 */

export function inrToPaise(amountInr: unknown): number {
  const n = Number(amountInr);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100);
}

export function amountsMatch(paidMinor: unknown, expectedMinor: unknown): boolean {
  const paid = Math.round(Number(paidMinor));
  const expected = Math.round(Number(expectedMinor));
  if (!Number.isFinite(paid) || !Number.isFinite(expected)) return false;
  if (paid <= 0 || expected <= 0) return false;
  return paid === expected;
}

export function razorpayPaidPaise(payment: { amount?: unknown } | null | undefined): number {
  return Math.round(Number(payment?.amount || 0));
}

export function stripePaidMinor(obj: Record<string, unknown> | null | undefined): number {
  if (!obj) return 0;
  return Math.round(Number(obj.amount_total ?? obj.amount_received ?? obj.amount ?? 0));
}

export function expectedStripeMinor(order: {
  charge_amount_minor?: unknown;
  charge_currency?: unknown;
  total?: unknown;
}): number {
  const locked = Math.round(Number(order.charge_amount_minor || 0));
  if (locked > 0) return locked;
  const currency = String(order.charge_currency || 'INR').toUpperCase();
  if (currency === 'INR') return inrToPaise(order.total);
  return 0;
}
