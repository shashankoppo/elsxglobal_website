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

/** Unpaid remainder after any stored wallet application. Null when the invoice total was not stored. */
export function invoiceAmountDueRupees(row: {
  total?: unknown;
  amount?: unknown;
  wallet_applied_paise?: unknown;
}): number | null {
  const total = invoiceRupees(row);
  if (total == null) return null;
  const applied = Math.max(0, Math.round(Number(row.wallet_applied_paise || 0)));
  return Math.max(0, total - applied / 100);
}

export function formatWhen(iso: unknown): string {
  if (typeof iso !== 'string' || !iso) return 'Date not stored';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Date not stored';
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function statusToneClass(status: string): string {
  if (isPaidStatus(status)) return 'bg-green-500/10 text-green-500';
  if (isRefundedStatus(status)) return 'bg-purple-500/10 text-purple-400';
  if (isUnpaidStatus(status)) return 'bg-amber-500/10 text-amber-500';
  return 'bg-white/5 text-text-secondary-v4';
}
