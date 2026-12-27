import { describe, expect, it } from 'vitest';
import { CLOUD_PRICING } from '@/lib/data/cloud-pricing';
import { getPlan } from '@/lib/platform/plan-registry';

describe('cloud-pricing vs plan-registry SSOT', () => {
  it('workers tiers match registry paise → INR', () => {
    const workers = CLOUD_PRICING.workers;
    expect(workers).toBeTruthy();
    for (const tier of workers.tiers) {
      const plan = getPlan(tier.id);
      expect(plan, `missing plan ${tier.id}`).toBeTruthy();
      expect(tier.monthlyPrice).toBe(Math.round(plan!.price_monthly_paise / 100));
    }
  });

  it('every cloud-pricing tier id is an active registry SKU with matching INR', () => {
    for (const product of Object.values(CLOUD_PRICING)) {
      for (const tier of product.tiers) {
        const plan = getPlan(tier.id);
        expect(plan, `missing plan ${tier.id}`).toBeTruthy();
        expect(plan!.is_active).not.toBe(false);
        expect(tier.monthlyPrice).toBe(Math.round(plan!.price_monthly_paise / 100));
        expect(tier.annualPrice).toBe(Math.round(plan!.price_annual_paise / 100));
      }
    }
  });

  it('does not advertise five-nines in workers features', () => {
    const blob = CLOUD_PRICING.workers.tiers.map((t) => t.features.join(' ')).join(' ');
    expect(blob.toLowerCase()).not.toMatch(/99\.999%/);
  });
});
