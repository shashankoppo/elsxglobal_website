import { describe, expect, it } from 'vitest';
import { actionNeedsPurchase } from '@/lib/billing/entitlement';

describe('cloud create entitlement', () => {
  it('requires a purchase for create and deploy verbs', () => {
    expect(actionNeedsPurchase('create_tunnel')).toBe(true);
    expect(actionNeedsPurchase('create_bucket')).toBe(true);
    expect(actionNeedsPurchase('deploy_worker')).toBe(true);
    expect(actionNeedsPurchase('deploy')).toBe(true);
    expect(actionNeedsPurchase('create_queue')).toBe(true);
    expect(actionNeedsPurchase('create_namespace')).toBe(true);
    expect(actionNeedsPurchase('add_rule')).toBe(true);
  });

  it('does not charge a purchase check for power actions on an owned server', () => {
    expect(actionNeedsPurchase('start')).toBe(false);
    expect(actionNeedsPurchase('stop')).toBe(false);
    expect(actionNeedsPurchase('restart')).toBe(false);
  });
});
