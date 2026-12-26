/**
 * hosting_subscriptions.amount historically stored INR rupees (order.total).
 * New writes store amount_paise and keep amount as rupees for invoice writers.
 * Display always converts to paise for formatPaiseAsInr.
 */

export function subscriptionDisplayPaise(row: {
  amount?: unknown;
  amount_paise?: unknown;
}): number | null {
  const paise = Number(row.amount_paise);
  if (Number.isFinite(paise) && paise > 0) return Math.round(paise);
  const amount = Number(row.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  // Legacy rows stored rupees in `amount` (₹1,480 → 1480, not 148000).
  return Math.round(amount * 100);
}
