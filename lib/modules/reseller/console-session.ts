/**
 * Classify GET /api/reseller/console outcomes for the office UI.
 * Auth remains on the server via supabase.auth.getUser().
 */

import type { ResellerConsoleGate, ResellerConsoleSnapshot } from './types';

export function newResellerIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

/** Surface the real reseller API failure instead of a generic Request failed. */
export function readResellerApiError(status: number, raw: string): string {
  const text = (raw || '').trim();
  if (status === 401) return 'Sign in again to continue.';
  if (status === 403) return textJsonMessage(text) || 'This reseller action is not allowed.';
  if (!text) return `Save failed (HTTP ${status}).`;
  try {
    const json = JSON.parse(text) as {
      detail?: unknown;
      error?: unknown;
      message?: unknown;
      title?: unknown;
    };
    const message = firstString(json.detail, json.error, json.message, json.title);
    if (message) return message;
  } catch {
    /* HTML or plain text from a proxy */
  }
  if (/^\s*</.test(text) || /<html/i.test(text)) {
    return `Save failed (HTTP ${status}). The server returned a page instead of JSON. Sign in again and retry.`;
  }
  return text.slice(0, 240) || `Save failed (HTTP ${status}).`;
}

function firstString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function textJsonMessage(text: string): string {
  if (!text) return '';
  try {
    const json = JSON.parse(text) as { detail?: unknown; error?: unknown; message?: unknown };
    return firstString(json.detail, json.error, json.message);
  } catch {
    return '';
  }
}

export function classifyResellerConsoleResponse(input: {
  status: number;
  body: Partial<ResellerConsoleSnapshot> | { error?: string } | null;
}): { gate: ResellerConsoleGate; snapshot: ResellerConsoleSnapshot | null } {
  if (input.status === 401) {
    return { gate: 'unauthorized', snapshot: null };
  }
  if (input.status >= 500 || input.status === 403) {
    return { gate: 'error', snapshot: null };
  }
  if (input.status !== 200 || !input.body) {
    return { gate: 'error', snapshot: null };
  }

  const body = input.body as Partial<ResellerConsoleSnapshot>;
  if (!body.reseller) {
    return {
      gate: 'not_reseller',
      snapshot: emptySnapshot(),
    };
  }

  const snapshot = normalizeSnapshot(body);
  if (
    body.blocked ||
    snapshot.reseller?.status !== 'active' ||
    (snapshot.reseller?.license && snapshot.reseller.license.allowed !== true)
  ) {
    return { gate: 'blocked', snapshot: { ...snapshot, blocked: true } };
  }
  return { gate: 'ready', snapshot };
}

function emptySnapshot(): ResellerConsoleSnapshot {
  return {
    reseller: null,
    customers: [],
    orders: [],
    services: [],
    ledger: [],
    payouts: [],
    invites: [],
    apiKeys: [],
    catalog: null,
    audit: [],
  };
}

function normalizeSnapshot(body: Partial<ResellerConsoleSnapshot>): ResellerConsoleSnapshot {
  return {
    reseller: body.reseller ?? null,
    customers: body.customers || [],
    orders: body.orders || [],
    services: body.services || [],
    ledger: body.ledger || [],
    payouts: body.payouts || [],
    invites: body.invites || [],
    apiKeys: body.apiKeys || [],
    catalog: body.catalog ?? null,
    kpis: body.kpis,
    brand: body.brand,
    storefront: body.storefront,
    site: body.site,
    webhooks: body.webhooks,
    audit: body.audit || [],
    commerce: body.commerce,
    connectors: body.connectors,
    keysAllowed: body.keysAllowed,
    blocked: body.blocked,
  };
}
