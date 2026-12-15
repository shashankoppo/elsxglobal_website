import { describe, expect, it } from 'vitest';
import { mintWriteKey } from '@/lib/modules/analytics';

describe('VaultAnalytics write keys', () => {
  it('mints va_ prefixed keys with hash and prefix', () => {
    const a = mintWriteKey();
    const b = mintWriteKey();
    expect(a.raw.startsWith('va_')).toBe(true);
    expect(a.hash).toHaveLength(64);
    expect(a.prefix).toBe(a.raw.slice(0, 10));
    expect(a.raw).not.toBe(b.raw);
  });
});
