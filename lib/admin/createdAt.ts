/**
 * Staff corrections for commercial issued dates.
 * created_at stays the original row timestamp. Audit log rows keep the save clock.
 */

const MIN_MS = Date.parse('1990-01-01T00:00:00.000Z');
const FUTURE_SKEW_MS = 5 * 60 * 1000;

export function parseCommercialCreatedAt(value: unknown, nowMs = Date.now()): { iso: string } | { error: string } {
  const raw = String(value ?? '').trim();
  if (!raw) return { error: 'Created date is required' };
  const parsed = new Date(raw);
  const time = parsed.getTime();
  if (!Number.isFinite(time)) return { error: 'Created date is not a valid timestamp' };
  if (time < MIN_MS) return { error: 'Created date is earlier than the supported migration range' };
  if (time > nowMs + FUTURE_SKEW_MS) return { error: 'Created date cannot be in the future' };
  return { iso: parsed.toISOString() };
}

export function toDatetimeLocalValue(value: unknown): string {
  if (value == null || value === '') return '';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function fromDatetimeLocalValue(value: string): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

export const CREATED_AT_ENTITIES = {
  service: { table: 'hosting_services', permission: 'admin.services.write' },
  order: { table: 'hosting_orders', permission: 'admin.orders.write' },
  invoice: { table: 'hosting_invoices', permission: 'admin.invoices.write' },
} as const;

export type CreatedAtEntity = keyof typeof CREATED_AT_ENTITIES;
