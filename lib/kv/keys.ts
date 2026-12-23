export const MAX_NAMESPACE_NAME = 63;
export const MIN_NAMESPACE_NAME = 2;
export const MAX_NAMESPACE_DESCRIPTION = 240;
export const MAX_KEY_LENGTH = 512;
export const MAX_VALUE_BYTES = 64 * 1024;
export const MAX_TTL_SECONDS = 365 * 24 * 60 * 60;
export const MAX_LIST_KEYS = 500;
export const PREVIEW_CHARS = 80;

const NAMESPACE_RE = /^[a-z0-9](?:[a-z0-9_-]{0,61}[a-z0-9])?$/;

export function sanitizeNamespaceName(raw: string): string | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('..') || /[\\/]/.test(input)) return null;
  const name = input
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < MIN_NAMESPACE_NAME || name.length > MAX_NAMESPACE_NAME) return null;
  if (!NAMESPACE_RE.test(name)) return null;
  return name;
}

export function sanitizeNamespaceDescription(raw: unknown): string | null {
  if (raw === undefined || raw === null) return '';
  const text = String(raw).trim();
  if (text.length > MAX_NAMESPACE_DESCRIPTION) return null;
  return text;
}

export function sanitizeKvKey(raw: string): string | null {
  const key = String(raw || '').trim();
  if (!key || key.length > MAX_KEY_LENGTH) return null;
  if (/[\0\r\n\t]/.test(key)) return null;
  if (key.includes('..')) return null;
  return key;
}

export function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function sanitizeKvValue(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const value = typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
  if (utf8Bytes(value) > MAX_VALUE_BYTES) return null;
  if (value.includes('\0')) return null;
  return value;
}

export function sanitizeTtlSeconds(raw: unknown): number | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const ttl = Number(raw);
  if (!Number.isFinite(ttl)) return null;
  const value = Math.floor(ttl);
  if (value === 0) return undefined;
  if (value < 1 || value > MAX_TTL_SECONDS) return null;
  return value;
}

export function sanitizeKeyPrefix(raw: string): string | null {
  const prefix = String(raw || '').trim();
  if (!prefix) return '';
  if (prefix.length > MAX_KEY_LENGTH) return null;
  if (/[\0\r\n\t]/.test(prefix)) return null;
  return prefix;
}

export function escapeLikePrefix(prefix: string): string {
  return prefix.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

export function isExpired(expiresAt?: string | null, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const at = new Date(expiresAt).getTime();
  return Number.isFinite(at) && at <= now;
}

export function remainingTtlSeconds(expiresAt?: string | null, now = Date.now()): number | null {
  if (!expiresAt) return null;
  const at = new Date(expiresAt).getTime();
  if (!Number.isFinite(at)) return null;
  const remaining = Math.ceil((at - now) / 1000);
  return remaining > 0 ? remaining : 0;
}

export function expiresAtFromTtl(ttlSeconds?: number, now = Date.now()): string | null {
  if (!ttlSeconds || ttlSeconds <= 0) return null;
  return new Date(now + ttlSeconds * 1000).toISOString();
}

export function valuePreview(value: string, max = PREVIEW_CHARS): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max)}…`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

export function formatTtlLabel(ttlSeconds: number | null | undefined, expiresAt?: string | null): string {
  if (!expiresAt || ttlSeconds == null) return 'No expiry';
  if (ttlSeconds <= 0) return 'Expired';
  if (ttlSeconds < 60) return `${ttlSeconds}s left`;
  if (ttlSeconds < 3600) return `${Math.floor(ttlSeconds / 60)}m left`;
  if (ttlSeconds < 86400) return `${Math.floor(ttlSeconds / 3600)}h left`;
  return `${Math.floor(ttlSeconds / 86400)}d left`;
}
