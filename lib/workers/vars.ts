import { utf8Bytes } from '@/lib/workers/inventory';

export const MAX_WORKER_ENV_VARS = 64;
export const MAX_WORKER_ENV_VALUE = 4096;
export const MAX_WORKER_HOSTNAME = 253;

const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const HOST_RE = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export type WorkerEnvRecord = {
  value: string;
  secret: boolean;
};

export type WorkerEnvPublic = {
  key: string;
  secret: boolean;
  hasValue: boolean;
};

export function sanitizeWorkerEnvKey(raw: unknown): string | null {
  const key = String(raw || '').trim();
  return ENV_KEY_RE.test(key) ? key : null;
}

export function sanitizeWorkerEnvValue(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.includes('\0')) return null;
  if (utf8Bytes(raw) > MAX_WORKER_ENV_VALUE) return null;
  return raw;
}

export function parseWorkerEnv(raw: unknown): Record<string, WorkerEnvRecord> {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Record<string, WorkerEnvRecord> = {};
  for (const [rawKey, rawValue] of Object.entries(source)) {
    const key = sanitizeWorkerEnvKey(rawKey);
    if (!key) continue;
    if (typeof rawValue === 'string') {
      const value = sanitizeWorkerEnvValue(rawValue);
      if (value === null) continue;
      out[key] = { value, secret: false };
      continue;
    }
    if (!rawValue || typeof rawValue !== 'object') continue;
    const item = rawValue as Record<string, unknown>;
    const value = sanitizeWorkerEnvValue(item.value);
    if (value === null) continue;
    out[key] = { value, secret: Boolean(item.secret) };
    if (Object.keys(out).length >= MAX_WORKER_ENV_VARS) break;
  }
  return out;
}

export function publicWorkerEnv(env: Record<string, WorkerEnvRecord>): WorkerEnvPublic[] {
  return Object.keys(env)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => ({ key, secret: env[key].secret, hasValue: env[key].value.length > 0 }));
}

export function workerEnvValues(env: Record<string, WorkerEnvRecord>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, row] of Object.entries(env)) out[key] = row.value;
  return out;
}

export function upsertWorkerEnv(
  current: Record<string, WorkerEnvRecord>,
  input: { key: unknown; value: unknown; secret?: unknown },
): { ok: true; env: Record<string, WorkerEnvRecord> } | { ok: false; error: string } {
  const key = sanitizeWorkerEnvKey(input.key);
  if (!key) return { ok: false, error: 'Variable name must start with a letter or underscore and use letters, numbers, or underscore.' };
  const value = sanitizeWorkerEnvValue(input.value);
  if (value === null) return { ok: false, error: `Variable value must be text up to ${MAX_WORKER_ENV_VALUE} bytes.` };
  if (!current[key] && Object.keys(current).length >= MAX_WORKER_ENV_VARS) {
    return { ok: false, error: `This worker already stores ${MAX_WORKER_ENV_VARS} variables.` };
  }
  return { ok: true, env: { ...current, [key]: { value, secret: Boolean(input.secret) } } };
}

export function removeWorkerEnv(
  current: Record<string, WorkerEnvRecord>,
  rawKey: unknown,
): { ok: true; env: Record<string, WorkerEnvRecord> } | { ok: false; error: string } {
  const key = sanitizeWorkerEnvKey(rawKey);
  if (!key) return { ok: false, error: 'Variable name is required.' };
  if (!current[key]) return { ok: false, error: 'That variable is not stored on this worker.' };
  const next = { ...current };
  delete next[key];
  return { ok: true, env: next };
}

export function sanitizeWorkerHostname(raw: unknown): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || String(raw).trim() === '') return null;
  const host = String(raw)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (host.length > MAX_WORKER_HOSTNAME) return undefined;
  if (!HOST_RE.test(host)) return undefined;
  if (host === 'localhost' || host.endsWith('.local')) return undefined;
  return host;
}
