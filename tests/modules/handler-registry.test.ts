import { describe, expect, it } from 'vitest';
import {
  assertApiKeyScope,
  assertSpendCap,
  dispatchRegisteredHandler,
  escalateTierForValue,
} from '@/lib/modules/intelligence/handlerRegistry';
import { DomainError, ScopeDeniedError, SpendCapExceededError } from '@/lib/modules/errors';
import type { ActionIntent } from '@/lib/action-gateway/types';
import { requireIdempotencyKey } from '@/lib/modules/intelligence/idempotency';
import { IdempotencyRequiredError } from '@/lib/modules/errors';

function intent(partial: Partial<ActionIntent>): ActionIntent {
  return {
    intentId: '00000000-0000-4000-8000-000000000001',
    targetService: 'reseller',
    actionVerb: 'order.create',
    resourceUri: 'reseller/order',
    parameters: {},
    idempotencyKey: 'idem-test-key-01',
    createdAt: new Date().toISOString(),
    actor: { id: 'u1', type: 'user', tenantId: 't1', roles: ['reseller'] },
    ...partial,
  };
}

describe('Action Gateway financial circuit breakers', () => {
  it('escalates tier on high order value', () => {
    expect(escalateTierForValue(intent({ parameters: { amount_paise: 6_000_000 } }), 1)).toBe(2);
    expect(escalateTierForValue(intent({ parameters: { amount_paise: 30_000_000 } }), 1)).toBe(3);
  });

  it('escalates destructive verbs to tier 3', () => {
    expect(escalateTierForValue(intent({ actionVerb: 'terminate' }), 1)).toBe(3);
  });

  it('enforces scopes and spend caps', () => {
    expect(() => assertApiKeyScope(['reseller:read'], 'reseller.order.create')).toThrow(ScopeDeniedError);
    expect(() =>
      assertSpendCap({ maxOrderPaise: 1000, orderPaise: 2000 })
    ).toThrow(SpendCapExceededError);
    expect(() =>
      assertSpendCap({ dailyCapPaise: 5000, dailyUsedPaise: 4000, orderPaise: 2000 })
    ).toThrow(SpendCapExceededError);
  });

  it('requires Idempotency-Key on mutations', () => {
    expect(() => requireIdempotencyKey(null)).toThrow(IdempotencyRequiredError);
    expect(() => requireIdempotencyKey('short')).toThrow(IdempotencyRequiredError);
    expect(requireIdempotencyKey('idem-key-long-enough')).toBe('idem-key-long-enough');
  });

  it('fails closed on unregistered verbs', async () => {
    await expect(
      dispatchRegisteredHandler(
        intent({ targetService: 'compute', actionVerb: 'wipe.disk.unregistered' })
      )
    ).rejects.toMatchObject({ code: 'handler_unregistered' } satisfies Partial<DomainError>);
  });
});
