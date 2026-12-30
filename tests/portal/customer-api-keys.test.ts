import { describe, expect, it } from 'vitest';
import { hashCustomerApiKey, mintCustomerApiKeyMaterial, publicCustomerApiKey } from '@/lib/portal/customerApiKeys';
import { sanitizeCustomerApiScopes } from '@/lib/portal/customerApiScopes';

describe('customer API keys', () => {
  it('mints a vh_live secret and stores only the hash', () => {
    const minted = mintCustomerApiKeyMaterial();
    expect(minted.raw.startsWith('vh_live_')).toBe(true);
    expect(minted.hash).toBe(hashCustomerApiKey(minted.raw));
    expect(minted.hash).not.toBe(minted.raw);
    expect(minted.prefix).toBe(minted.raw.slice(0, 16));
  });

  it('never returns key_hash from the public projection', () => {
    const pub = publicCustomerApiKey({
      id: 'k1',
      user_id: 'u1',
      name: 'CLI',
      key_prefix: 'vh_live_abcd1234',
      key_hash: 'SHOULD-NOT-LEAK',
      scopes: ['dns:read', 'storage:read'],
      is_active: true,
      created_at: '2026-12-28T00:00:00.000Z',
    });
    expect(JSON.stringify(pub)).not.toContain('SHOULD-NOT-LEAK');
    expect(pub).not.toHaveProperty('key_hash');
    expect(pub.scopes).toEqual(['dns:read', 'storage:read']);
  });

  it('keeps only allowlisted scopes and defaults to read', () => {
    expect(sanitizeCustomerApiScopes(['dns:read', 'admin', 'dns:read'])).toEqual(['dns:read']);
    expect(sanitizeCustomerApiScopes([])).toEqual(['read']);
    expect(sanitizeCustomerApiScopes('*')).toEqual(['read']);
  });
});
