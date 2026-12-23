import { describe, expect, it } from 'vitest';
import { CONTACT } from '@/lib/contact';
import {
  AI_KEY_PREFIX,
  fulfillmentHint,
  hashApiKey,
  keyListLeaksSecret,
  mapPublicKey,
  mintApiKey,
  playgroundCopy,
  publicChatNote,
  publicKeyPrefix,
  rollupUsage,
  runtimeCopy,
  sanitizeKeyName,
  spendCopy,
  supportLine,
} from '@/lib/ai/gatewayDesk';
import type { LiteLLMProbeResult } from '@/lib/ai/litellmConfig';

function probe(partial: Partial<LiteLLMProbeResult>): LiteLLMProbeResult {
  return {
    ok: false,
    configured: false,
    reachable: false,
    authenticated: false,
    statusCode: 0,
    latencyMs: 12,
    message: 'internal probe text must not leak',
    ...partial,
  };
}

describe('AI gateway desk helpers', () => {
  it('sanitizes key names and rejects unsafe labels', () => {
    expect(sanitizeKeyName('  Portal playground  ')).toBe('Portal playground');
    expect(sanitizeKeyName('ci_key-1')).toBe('ci_key-1');
    expect(sanitizeKeyName('')).toBeNull();
    expect(sanitizeKeyName('../etc')).toBeNull();
    expect(sanitizeKeyName('a'.repeat(80))).toBeNull();
  });

  it('mints a secret once and stores only a hash plus short prefix', () => {
    const minted = mintApiKey();
    expect(minted.secret.startsWith(AI_KEY_PREFIX)).toBe(true);
    expect(minted.secret.length).toBeGreaterThan(20);
    expect(minted.prefix).toBe(minted.secret.slice(0, 12));
    expect(minted.hash).toBe(hashApiKey(minted.secret));
    expect(minted.hash).not.toContain(minted.secret);
    expect(publicKeyPrefix(minted.prefix)).toBe(`${minted.prefix}…`);
  });

  it('never lists hashes or full secrets in public key rows', () => {
    const row = mapPublicKey({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'CI',
      key_prefix: 'vh_ai_abcd',
      created_at: '2026-12-24T00:00:00.000Z',
      last_used_at: null,
      is_active: true,
    });
    expect(row.prefix).toBe('vh_ai_abcd…');
    expect(keyListLeaksSecret({ keys: [row] })).toBe(false);
    expect(keyListLeaksSecret({ keys: [{ ...row, secret: 'vh_ai_' + 'ab'.repeat(24) }] })).toBe(true);
    expect(keyListLeaksSecret({ key_hash: 'deadbeef' })).toBe(true);
  });

  it('reports unconfigured LiteLLM without claiming live providers or cache hits', () => {
    const copy = runtimeCopy(probe({ configured: false }));
    expect(copy.status).toBe('unconfigured');
    expect(copy.operational).toBe(false);
    expect(copy.title).toMatch(/not configured/i);
    expect(copy.detail).toMatch(/optional/i);
    expect(copy.detail).not.toMatch(/cache hit rate|15\+|global AI gateway/i);
    expect(playgroundCopy(false).available).toBe(false);
    expect(playgroundCopy(false).detail).toMatch(/does not run a client-side simulator/i);
  });

  it('treats a successful /models probe as runtime-only status', () => {
    const copy = runtimeCopy(
      probe({
        ok: true,
        configured: true,
        reachable: true,
        authenticated: true,
        modelsSample: ['gpt-4o-mini', 'gemini-2.0-flash'],
      }),
    );
    expect(copy.status).toBe('operational');
    expect(copy.modelCount).toBe(2);
    expect(copy.detail).toMatch(/live probe/i);
    expect(playgroundCopy(true).available).toBe(true);
  });

  it('rolls up real usage rows and leaves spend null when the table cannot be read', () => {
    const missing = rollupUsage(null, false);
    expect(missing.tokens).toBeNull();
    expect(missing.spendPaise).toBeNull();
    expect(spendCopy(false, null)).toMatch(/omitted rather than estimated/i);

    const empty = rollupUsage([], true);
    expect(empty.tokens).toBe(0);
    expect(empty.spendPaise).toBe(0);
    expect(empty.detail).toMatch(/Empty is shown as zero/i);

    const filled = rollupUsage(
      [
        { quantity: 100, unit_price_paise: 2, amount_paise: 200 },
        { quantity: 50, unit_price_paise: 2 },
      ],
      true,
    );
    expect(filled.tokens).toBe(150);
    expect(filled.spendPaise).toBe(300);
  });

  it('keeps fulfillment hints short and drops anything that looks like a secret', () => {
    expect(fulfillmentHint({ litellm_virtual_key_hint: 'sk-abc…wxyz' })).toBeNull();
    expect(fulfillmentHint({ litellm_virtual_key_hint: 'vh_ai_' + 'ab'.repeat(20) })).toBeNull();
    expect(fulfillmentHint({ litellm_virtual_key_hint: 'abcd…wxyz' })).toBe('abcd…wxyz');
    expect(publicChatNote().publicChatPath).toBe('/api/v1/ai/chat/completions');
    expect(supportLine()).toContain(CONTACT.email.support);
  });
});
