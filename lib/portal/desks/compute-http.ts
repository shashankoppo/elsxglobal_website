/**
 * Client-safe helpers for assigned compute desks.
 * Auth stays on existing session cookies. No invented meters.
 */

export function apiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string') return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function dataOf(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object') return {};
  const root = payload as Record<string, unknown>;
  const data = root.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  return root;
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object').map((item) => asRecord(item));
}

export function text(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  const next = String(value).trim();
  return next || fallback;
}

export function formatWhen(value: unknown): string {
  const raw = text(value);
  if (!raw) return '—';
  return raw.slice(0, 19).replace('T', ' ');
}

export function adapterConnected(backend: unknown): boolean {
  const row = asRecord(backend);
  return Boolean(row.configured) && Boolean(row.reachable);
}

const PENDING_GATEWAY_STATUSES = new Set([
  'require_confirmation',
  'require_step_up_auth',
  'enqueued_for_approval',
  'rejected',
]);

export function gatewayPending(payload: unknown): { intentId?: string; status?: string } | null {
  const data = dataOf(payload) as Record<string, unknown> & { gateway?: Record<string, unknown> };
  if (typeof data.status === 'string' && PENDING_GATEWAY_STATUSES.has(data.status)) {
    return data as { intentId?: string; status?: string };
  }
  const gateway = data.gateway;
  if (gateway && typeof gateway === 'object' && typeof gateway.status === 'string' && PENDING_GATEWAY_STATUSES.has(gateway.status)) {
    return gateway as { intentId?: string; status?: string };
  }
  return null;
}

export function meterValue(value: unknown): string | number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const raw = String(value).trim();
  return raw || null;
}

export async function readJson(res: Response): Promise<unknown> {
  return res.json().catch(() => ({}));
}
