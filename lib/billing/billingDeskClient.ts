/** Browser helpers for billing desk API envelopes. */

export function billingApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function unwrapBillingPayload<T extends Record<string, unknown>>(payload: unknown): T {
  if (!payload || typeof payload !== 'object') return {} as T;
  const body = payload as { data?: T } & T;
  if (body.data && typeof body.data === 'object') return body.data;
  return body;
}

export async function fetchBillingJson(path: string): Promise<{ ok: boolean; status: number; json: unknown }> {
  const res = await fetch(path, { cache: 'no-store' });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}
