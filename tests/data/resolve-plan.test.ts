import { describe, expect, it } from 'vitest';
import { resolvePlan } from '@/lib/data/all-plans';

describe('resolvePlan', () => {
  it('returns a registry plan for a published id', () => {
    const plan = resolvePlan('ssl-dv-starter');
    expect(plan.id).toBe('ssl-dv-starter');
    expect(plan.price_monthly).toBeGreaterThan(0);
  });

  it('throws when the plan id is missing or unknown', () => {
    expect(() => resolvePlan('')).toThrow(/Plan id is required/);
    expect(() => resolvePlan('not-a-real-plan')).toThrow(/Unknown plan/);
  });
});
