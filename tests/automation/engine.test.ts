import { describe, expect, it } from 'vitest';
import { DEFAULT_AUTOMATION_RULES } from '@/lib/automation/engine';

describe('automation defaults', () => {
  it('ships payment, SLA, signup, and quota rules', () => {
    const triggers = DEFAULT_AUTOMATION_RULES.map((rule) => rule.trigger_event);
    expect(triggers).toEqual([
      'billing.payment_failed',
      'ops.sla_breach',
      'user.signup',
      'quota.exhausted',
    ]);
  });
});
