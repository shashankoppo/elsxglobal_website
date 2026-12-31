import { describe, expect, it } from 'vitest';
import { getActivePlans } from '@/lib/platform/plan-registry';
import { planFeatureLabels } from '@/lib/platform/plan-copy';
import { PLAN_SPEC_ROWS, planSpecValue } from '@/lib/platform/plan-compare';

describe('plan compare specs', () => {
  it('reads VPS CPU, RAM, storage, and bandwidth from registry features', () => {
    const nano = getActivePlans('vps').find((plan) => plan.id === 'vps-nano');
    expect(nano).toBeTruthy();
    const features = planFeatureLabels(nano!.features);
    expect(planSpecValue(features, PLAN_SPEC_ROWS[0].pattern)).toBe('1 vCPU');
    expect(planSpecValue(features, PLAN_SPEC_ROWS[1].pattern)).toBe('2 GB RAM');
    expect(planSpecValue(features, PLAN_SPEC_ROWS[2].pattern)).toBe('40 GB NVMe Storage');
    expect(planSpecValue(features, PLAN_SPEC_ROWS[3].pattern)).toBe('1 TB Bandwidth');
  });

  it('does not treat uncounted shared labels as website or bandwidth quotas', () => {
    const pro = getActivePlans('shared_hosting').find((plan) => plan.id === 'shared-pro');
    const business = getActivePlans('shared_hosting').find((plan) => plan.id === 'shared-business');
    expect(planSpecValue(planFeatureLabels(pro!.features), PLAN_SPEC_ROWS[4].pattern)).toBeNull();
    expect(planSpecValue(planFeatureLabels(business!.features), PLAN_SPEC_ROWS[3].pattern)).toBeNull();
    expect(planSpecValue(planFeatureLabels(getActivePlans('shared_hosting').find((plan) => plan.id === 'shared-starter')!.features), PLAN_SPEC_ROWS[4].pattern)).toBe('1 website');
  });
});
