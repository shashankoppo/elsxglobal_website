/**
 * Shared admin list query helpers. Search is applied on the server against
 * the live table, then desks may still refine the returned page.
 */

import { sanitizeAdminSearch } from '@/lib/admin/ops-search';

export type ListQuery = {
  q: string;
  status: string;
  limit: number;
  offset: number;
};

export function parseListQuery(payload: Record<string, unknown>, defaults?: { limit?: number }): ListQuery {
  const limit = Math.min(Math.max(Number(payload.limit || defaults?.limit || 100), 1), 500);
  const offset = Math.max(Number(payload.offset || 0), 0);
  const status = String(payload.status || payload.statusFilter || 'all').trim() || 'all';
  return {
    q: sanitizeAdminSearch(payload.q ?? payload.query ?? payload.search),
    status,
    limit,
    offset,
  };
}

export function ilikeOr(fields: string[], q: string): string {
  const needle = q.replace(/[%_,.()"'\\]/g, ' ').trim();
  return fields.map((field) => `${field}.ilike.%${needle}%`).join(',');
}

export function haystackMatch(row: Record<string, unknown>, q: string, fields: string[]): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return fields.some((field) => String(row[field] ?? '').toLowerCase().includes(needle));
}

export function paginateRows<T>(rows: T[], offset: number, limit: number): { rows: T[]; total: number } {
  return { rows: rows.slice(offset, offset + limit), total: rows.length };
}
