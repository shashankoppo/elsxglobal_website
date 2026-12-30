/** Stored order, invoice, and credit-note amounts are INR rupees, not paise. */

export function storedRupees(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount)) return null;
  return amount;
}

/** Prefer the stored total. Fall back to amount only when total was not stored. */
export function invoiceRupees(row: { total?: unknown; amount?: unknown }): number | null {
  if (row.total !== null && row.total !== undefined && row.total !== '') {
    return storedRupees(row.total);
  }
  return storedRupees(row.amount);
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** usage_records and credit_balances store paise integers. */
export function formatPaiseAsInr(paise: unknown): string | null {
  const amount = storedRupees(paise);
  if (amount == null) return null;
  return formatInr(amount / 100);
}

export function rowStatus(row: { status?: unknown; payment_status?: unknown }): string {
  const payment = String(row.payment_status || '').trim().toLowerCase();
  const status = String(row.status || '').trim().toLowerCase();
  return payment || status || 'unknown';
}

export function isRefundedStatus(status: string): boolean {
  return status === 'refunded';
}

export function isPaidStatus(status: string): boolean {
  return ['paid', 'active', 'fulfilled', 'completed', 'provisioning', 'approved'].includes(status);
}

export function isUnpaidStatus(status: string): boolean {
  return ['pending', 'pending_payment', 'pending_verification', 'payment_cancelled', 'payment_failed', 'unpaid', 'processing', 'draft', 'overdue', 'past_due'].includes(status);
}
