import { describe, expect, it } from 'vitest';
import {
  MAX_TTL_SECONDS,
  MAX_VALUE_BYTES,
  escapeLikePrefix,
  expiresAtFromTtl,
  formatBytes,
  formatTtlLabel,
  isExpired,
  remainingTtlSeconds,
  sanitizeKeyPrefix,
  sanitizeKvKey,
  sanitizeKvValue,
  sanitizeNamespaceDescription,
  sanitizeNamespaceName,
  sanitizeTtlSeconds,
  valuePreview,
} from '@/lib/kv/keys';

describe('kv console validation', () => {
  it('normalizes namespace names and rejects unsafe identifiers', () => {
    expect(sanitizeNamespaceName('Rate Limiter')).toBe('rate-limiter');
    expect(sanitizeNamespaceName('app_config')).toBe('app_config');
    expect(sanitizeNamespaceName('a')).toBeNull();
    expect(sanitizeNamespaceName('../etc')).toBeNull();
  });

  it('accepts keys and values within inventory limits', () => {
    expect(sanitizeKvKey(' user:4821:prefs ')).toBe('user:4821:prefs');
    expect(sanitizeKvKey('bad\nkey')).toBeNull();
    expect(sanitizeKvKey('../secret')).toBeNull();
    expect(sanitizeKvValue({ theme: 'dark' })).toBe('{"theme":"dark"}');
    expect(sanitizeKvValue('')).toBe('');
    expect(sanitizeKvValue(null)).toBeNull();
    expect(sanitizeKvValue('x'.repeat(MAX_VALUE_BYTES + 1))).toBeNull();
    expect(sanitizeNamespaceDescription('Session cache')).toBe('Session cache');
    expect(sanitizeNamespaceDescription('x'.repeat(241))).toBeNull();
  });

  it('validates TTL and reports remaining time from stored expiry', () => {
    expect(sanitizeTtlSeconds('')).toBeUndefined();
    expect(sanitizeTtlSeconds(0)).toBeUndefined();
    expect(sanitizeTtlSeconds(3600)).toBe(3600);
    expect(sanitizeTtlSeconds(MAX_TTL_SECONDS + 1)).toBeNull();
    expect(sanitizeTtlSeconds('nope')).toBeNull();
    const now = Date.parse('2026-12-24T00:00:00.000Z');
    const expires = expiresAtFromTtl(90, now);
    expect(expires).toBe('2026-12-24T00:01:30.000Z');
    expect(remainingTtlSeconds(expires, now)).toBe(90);
    expect(isExpired(expires, now)).toBe(false);
    expect(isExpired(expires, now + 91_000)).toBe(true);
    expect(formatTtlLabel(null, null)).toBe('No expiry');
    expect(formatTtlLabel(90, expires)).toBe('1m left');
  });

  it('escapes prefix wildcards and does not invent stored sizes', () => {
    expect(sanitizeKeyPrefix('user:')).toBe('user:');
    expect(escapeLikePrefix('user_%')).toBe('user\\_\\%');
    expect(valuePreview('abcdefghij', 4)).toBe('abcd…');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.50 KB');
  });
});
