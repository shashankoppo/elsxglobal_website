/**
 * Pages Functions inventory for this deployment.
 * Scripts invoke in-process at /p/<project>/functions/<name>. Not an isolate fleet.
 */

import { MAX_SCRIPT_BYTES, sanitizeScript, utf8Bytes } from '@/lib/workers/inventory';

export const MAX_PAGES_FUNCTIONS = 20;
export const MAX_PAGES_ENV_VARS = 64;
export const MAX_PAGES_ENV_VALUE = 4096;
export const DEFAULT_PAGES_FUNCTION_SCRIPT = `export default {
  async fetch() {
    return new Response('ok');
  },
};
`;

const FUNCTION_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

export type PagesFunctionRecord = {
  name: string;
  route: string;
  script: string;
  updatedAt: string;
};

export type PagesEnvRecord = {
  value: string;
  secret: boolean;
};

export type PagesEnvPublic = {
  key: string;
  secret: boolean;
  hasValue: boolean;
};

export function sanitizePagesFunctionName(raw: unknown): string | null {
  const input = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (input.length < 2 || input.length > 63) return null;
  if (!FUNCTION_NAME_RE.test(input)) return null;
  return input;
}

export function sanitizePagesFunctionRoute(raw: unknown, name: string): string | null {
  const fallback = `/functions/${name}`;
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const route = String(raw).trim();
  if (!route.startsWith('/') || route.includes('..') || /[\0\r\n\t ]/.test(route)) return null;
  if (route.length > 240) return null;
  return route;
}

export function sanitizePagesFunctionScript(raw: unknown): string | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') return DEFAULT_PAGES_FUNCTION_SCRIPT;
  return sanitizeScript(raw);
}

export function parsePagesFunctions(raw: unknown): PagesFunctionRecord[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: PagesFunctionRecord[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const item = row as Record<string, unknown>;
    const name = sanitizePagesFunctionName(item.name);
    const script = sanitizePagesFunctionScript(item.script);
    const route = name ? sanitizePagesFunctionRoute(item.route, name) : null;
    if (!name || !script || !route || seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      route,
      script,
      updatedAt: item.updatedAt ? String(item.updatedAt) : '',
    });
    if (out.length >= MAX_PAGES_FUNCTIONS) break;
  }
  return out;
}

export function upsertPagesFunction(
  current: PagesFunctionRecord[],
  input: { name: unknown; route?: unknown; script?: unknown },
): { ok: true; functions: PagesFunctionRecord[]; saved: PagesFunctionRecord } | { ok: false; error: string } {
  const name = sanitizePagesFunctionName(input.name);
  if (!name) return { ok: false, error: 'Function name must be 2–63 characters of letters, numbers, or hyphen.' };
  const route = sanitizePagesFunctionRoute(input.route, name);
  if (!route) return { ok: false, error: 'Function route must start with / and cannot contain spaces.' };
  const script = sanitizePagesFunctionScript(input.script);
  if (!script) return { ok: false, error: `Function script must be text up to ${MAX_SCRIPT_BYTES} bytes.` };
  const saved: PagesFunctionRecord = { name, route, script, updatedAt: new Date().toISOString() };
  const next = current.filter((row) => row.name !== name);
  if (next.length >= MAX_PAGES_FUNCTIONS && !current.some((row) => row.name === name)) {
    return { ok: false, error: `This project already stores ${MAX_PAGES_FUNCTIONS} functions.` };
  }
  next.push(saved);
  next.sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, functions: next, saved };
}

export function removePagesFunction(
  current: PagesFunctionRecord[],
  rawName: unknown,
): { ok: true; functions: PagesFunctionRecord[] } | { ok: false; error: string } {
  const name = sanitizePagesFunctionName(rawName);
  if (!name) return { ok: false, error: 'Function name is required.' };
  if (!current.some((row) => row.name === name)) return { ok: false, error: 'That Pages function is not stored on this project.' };
  return { ok: true, functions: current.filter((row) => row.name !== name) };
}

export function findPagesFunction(current: PagesFunctionRecord[], rawName: unknown): PagesFunctionRecord | null {
  const name = sanitizePagesFunctionName(rawName);
  if (!name) return null;
  return current.find((row) => row.name === name) || null;
}

export function sanitizePagesEnvKey(raw: unknown): string | null {
  const key = String(raw || '').trim();
  if (!ENV_KEY_RE.test(key)) return null;
  return key;
}

export function sanitizePagesEnvValue(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.includes('\0')) return null;
  if (utf8Bytes(raw) > MAX_PAGES_ENV_VALUE) return null;
  return raw;
}

export function parsePagesEnv(raw: unknown): Record<string, PagesEnvRecord> {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Record<string, PagesEnvRecord> = {};
  for (const [rawKey, rawValue] of Object.entries(source)) {
    const key = sanitizePagesEnvKey(rawKey);
    if (!key) continue;
    if (typeof rawValue === 'string') {
      const value = sanitizePagesEnvValue(rawValue);
      if (value === null) continue;
      out[key] = { value, secret: false };
      continue;
    }
    if (!rawValue || typeof rawValue !== 'object') continue;
    const item = rawValue as Record<string, unknown>;
    const value = sanitizePagesEnvValue(item.value);
    if (value === null) continue;
    out[key] = { value, secret: Boolean(item.secret) };
    if (Object.keys(out).length >= MAX_PAGES_ENV_VARS) break;
  }
  return out;
}

export function publicPagesEnv(env: Record<string, PagesEnvRecord>): PagesEnvPublic[] {
  return Object.keys(env)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => ({
      key,
      secret: env[key].secret,
      hasValue: env[key].value.length > 0,
    }));
}

export function pagesEnvValues(env: Record<string, PagesEnvRecord>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, row] of Object.entries(env)) out[key] = row.value;
  return out;
}

export function upsertPagesEnv(
  current: Record<string, PagesEnvRecord>,
  input: { key: unknown; value: unknown; secret?: unknown },
): { ok: true; env: Record<string, PagesEnvRecord> } | { ok: false; error: string } {
  const key = sanitizePagesEnvKey(input.key);
  if (!key) return { ok: false, error: 'Variable name must start with a letter or underscore and use letters, numbers, or underscore.' };
  const value = sanitizePagesEnvValue(input.value);
  if (value === null) return { ok: false, error: `Variable value must be text up to ${MAX_PAGES_ENV_VALUE} bytes.` };
  if (!current[key] && Object.keys(current).length >= MAX_PAGES_ENV_VARS) {
    return { ok: false, error: `This project already stores ${MAX_PAGES_ENV_VARS} environment variables.` };
  }
  return {
    ok: true,
    env: {
      ...current,
      [key]: { value, secret: Boolean(input.secret) },
    },
  };
}

export function removePagesEnv(
  current: Record<string, PagesEnvRecord>,
  rawKey: unknown,
): { ok: true; env: Record<string, PagesEnvRecord> } | { ok: false; error: string } {
  const key = sanitizePagesEnvKey(rawKey);
  if (!key) return { ok: false, error: 'Variable name is required.' };
  if (!current[key]) return { ok: false, error: 'That environment variable is not stored on this project.' };
  const next = { ...current };
  delete next[key];
  return { ok: true, env: next };
}

export function pagesFunctionInvokePath(projectName: string, functionName: string, suffix = ''): string {
  const extra = suffix.replace(/^\/+/, '');
  return extra ? `/p/${projectName}/functions/${functionName}/${extra}` : `/p/${projectName}/functions/${functionName}`;
}
