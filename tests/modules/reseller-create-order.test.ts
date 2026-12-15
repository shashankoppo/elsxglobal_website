import { describe, expect, it } from 'vitest';
import { validatePlanForOrder, getPlan } from '@/lib/platform/plan-registry';
import { assertSpendCap } from '@/lib/modules/intelligence/handlerRegistry';
import { SpendCapExceededError } from '@/lib/modules/errors';

describe('reseller order_create preconditions', () => {
  it('rejects unknown / free plans via registry', () => {
    expect(validatePlanForOrder('not-a-real-plan', 'monthly').valid).toBe(false);
    const starter = getPlan('shared-starter') || getPlan('vps-starter');
    // At least one purchasable plan exists in registry
    const anyPaid = starter || getPlan('vps-standard');
    expect(anyPaid).toBeTruthy();
    if (anyPaid) {
      expect(validatePlanForOrder(anyPaid.id, 'monthly').valid).toBe(true);
    }
  });

  it('enforces spend cap before order insert would burn quota', () => {
    expect(() =>
      assertSpendCap({
        maxOrderPaise: 1000,
        orderPaise: 5000,
      })
    ).toThrow(SpendCapExceededError);
    expect(() =>
      assertSpendCap({
        dailyCapPaise: 10_000,
        dailyUsedPaise: 9_000,
        orderPaise: 2_000,
      })
    ).toThrow(SpendCapExceededError);
  });
});
