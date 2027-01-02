import { apiErrorMessage } from '@/lib/portal/desk-contract';

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object').map((item) => asRecord(item));
}

export function dataOf(payload: unknown): Record<string, unknown> {
  const root = asRecord(payload);
  const data = root.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) return asRecord(data);
  return root;
}

export function pickList(payload: unknown, keys: string[]): Record<string, unknown>[] {
  const data = dataOf(payload);
  for (const key of keys) {
    const list = asList(data[key]);
    if (list.length) return list;
  }
  for (const key of keys) {
    if (Array.isArray(data[key])) return [];
  }
  return [];
}

export function text(value: unknown, fallback = ''): string {
  if (value == null) return fallback;
  const next = String(value).trim();
  return next || fallback;
}

export async function readJson(res: Response): Promise<unknown> {
  return res.json().catch(() => null);
}

export async function getJson(path: string): Promise<{ ok: boolean; status: number; json: unknown; error: string | null }> {
  try {
    const res = await fetch(path, { cache: 'no-store', credentials: 'include' });
    const json = await readJson(res);
    return {
      ok: res.ok,
      status: res.status,
      json,
      error: res.ok ? null : apiErrorMessage(json, 'This desk could not be loaded.'),
    };
  } catch {
    return { ok: false, status: 0, json: null, error: 'This desk could not be loaded. Check the connection and retry.' };
  }
}

export async function sendJson(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; json: unknown; error: string | null }> {
  try {
    const res = await fetch(path, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await readJson(res);
    return {
      ok: res.ok,
      status: res.status,
      json,
      error: res.ok ? null : apiErrorMessage(json, 'The desk action was not saved.'),
    };
  } catch {
    return { ok: false, status: 0, json: null, error: 'The desk action was not saved. Check the connection and retry.' };
  }
}

export async function sendForm(
  path: string,
  form: FormData,
): Promise<{ ok: boolean; status: number; json: unknown; error: string | null }> {
  try {
    const res = await fetch(path, { method: 'POST', credentials: 'include', body: form });
    const json = await readJson(res);
    return {
      ok: res.ok,
      status: res.status,
      json,
      error: res.ok ? null : apiErrorMessage(json, 'The upload was not saved.'),
    };
  } catch {
    return { ok: false, status: 0, json: null, error: 'The upload was not saved. Check the connection and retry.' };
  }
}

export function matchesQuery(haystack: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return haystack.toLowerCase().includes(q);
}

export function mutationError(
  result: { status: number; error: string | null },
  fallback: string,
  purchase = 'Purchase the matching plan before changing this desk.',
): string {
  if (result.status === 402) return result.error || purchase;
  return result.error || fallback;
}
