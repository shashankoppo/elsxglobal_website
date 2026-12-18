/**
 * Hard business invariant — canonical VPS paise prices from plan-registry SSOT.
 * Unit is PAISE (integer). 1 INR = 100 paise.
 * Nano ₹1,480 / Standard ₹2,960 / Pro ₹5,850 / Elite ₹11,700
 */
import { describe, expect, it } from 'vitest';
import { getPlan, PLAN_REGISTRY } from '@/lib/platform/plan-registry';

describe('invariant: VPS pricing SSOT (paise)', () => {
  it('SSOT stores prices in paise (integer), not rupees', () => {
    const nano = getPlan('vps-nano');
    expect(nano).toBeTruthy();
    expect(Number.isInteger(nano!.price_monthly_paise)).toBe(true);
    // ₹1,480/mo → 148000 paise (×100). If this were rupees stored as 1480, fail loudly.
    expect(nano!.price_monthly_paise).toBeGreaterThan(10_000);
  });

  it('Nano / Standard / Pro / Elite monthly paise match founder invariants', () => {
    expect(getPlan('vps-nano')!.price_monthly_paise).toBe(148_000); // ₹1,480
    expect(getPlan('vps-standard')!.price_monthly_paise).toBe(296_000); // ₹2,960
    expect(getPlan('vps-pro')!.price_monthly_paise).toBe(585_000); // ₹5,850
    expect(getPlan('vps-elite')!.price_monthly_paise).toBe(1_170_000); // ₹11,700
  });

  it('rupee display equals paise / 100 for the four canonical SKUs', () => {
    const cases = [
      ['vps-nano', 1480],
      ['vps-standard', 2960],
      ['vps-pro', 5850],
      ['vps-elite', 11700],
    ] as const;
    for (const [id, inr] of cases) {
      const plan = getPlan(id)!;
      expect(plan.price_monthly_paise / 100).toBe(inr);
    }
  });

  it('PLAN_REGISTRY still contains the four VPS ids', () => {
    const ids = new Set(PLAN_REGISTRY.map((p) => p.id));
    for (const id of ['vps-nano', 'vps-standard', 'vps-pro', 'vps-elite']) {
      expect(ids.has(id)).toBe(true);
    }
  });
});
