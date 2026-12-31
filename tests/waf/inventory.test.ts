import { describe, expect, it } from 'vitest';
import {
  ADAPTER_ABSENT,
  catalogPlans,
  honestyCopy,
  inventoryStatus,
  inventoryStatusLabel,
  mapPolicy,
  meterCopy,
  runtimeStatusLabel,
  sanitizeInventoryStatus,
  sanitizeMode,
  sanitizePolicyName,
  sanitizeRuleset,
  sanitizeTargetDomain,
} from '@/lib/waf/inventory';
import { getPlan } from '@/lib/platform/plan-registry';

describe('waf policy inventory', () => {
  it('validates policy names, domains, mode, and ruleset without treating them as live', () => {
    expect(sanitizePolicyName(' Marketing site ')).toBe('Marketing site');
    expect(sanitizePolicyName('a')).toBeNull();
    expect(sanitizePolicyName('bad\nname')).toBeNull();
    expect(sanitizeTargetDomain('')).toBeUndefined();
    expect(sanitizeTargetDomain('App.Example.COM')).toBe('app.example.com');
    expect(sanitizeTargetDomain('localhost')).toBeNull();
    expect(sanitizeTargetDomain('https://app.example.com')).toBeNull();
    expect(sanitizeMode('')).toBeUndefined();
    expect(sanitizeMode('block')).toBe('block');
    expect(sanitizeMode('challenge')).toBeNull();
    expect(sanitizeRuleset('')).toBeUndefined();
    expect(sanitizeRuleset('owasp_core')).toBe('owasp_core');
    expect(sanitizeRuleset('custom')).toBeNull();
    expect(sanitizeInventoryStatus('disabled')).toBe('disabled');
    expect(sanitizeInventoryStatus('active')).toBe('active');
    expect(sanitizeInventoryStatus('draft')).toBe('draft');
  });

  it('does not treat stored policies as a live WAF fleet or published analytics', () => {
    expect(inventoryStatus('draft')).toBe('draft');
    expect(inventoryStatusLabel('draft')).toBe('Stored, not inspecting');
    expect(inventoryStatusLabel('active')).toBe('Active — inspects /c/ and /w/');
    expect(runtimeStatusLabel()).toBe('Adapter not attached');
    expect(runtimeStatusLabel('active')).toBe('In-process inspect on this deployment');
    expect(ADAPTER_ABSENT.fleet).toBe(false);
    expect(ADAPTER_ABSENT.status).toBe('later');
    expect(ADAPTER_ABSENT.detail).toMatch(/blocked attacks/i);
    expect(meterCopy().hits).toBeNull();
    expect(meterCopy().blocked).toBeNull();
    expect(honestyCopy()).not.toMatch(/Cloudflare parity is live|AWS WAF is live|blocked attacks are live/i);
    const view = mapPolicy({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Marketing site',
      mode: 'detect',
      ruleset: 'owasp_core',
      target_domain: 'app.example.com',
      status: 'draft',
      provider: 'manual',
    });
    expect(view.hits).toBeNull();
    expect(view.blocked).toBeNull();
    expect(view.runtimeStatusLabel).toBe('In-process inspect on this deployment');
    expect(view.rules).toHaveLength(1);
    expect(view.rules[0]?.hits).toBeNull();
    expect(view.rules[0]?.blocked).toBeNull();
    expect(view.targetDomain).toBe('app.example.com');
  });

  it('reads WAF catalog prices from the plan registry', () => {
    const starter = getPlan('waf-starter');
    expect(starter?.category).toBe('waf');
    expect(catalogPlans().map((plan) => plan.id)).toContain('waf-starter');
    expect(catalogPlans()[0]?.monthlyPaise).toBe(starter?.price_monthly_paise);
    expect(catalogPlans().every((plan) => plan.features.every((feature) => !/scrubbing|blocked attack/i.test(feature)))).toBe(
      true,
    );
  });
});
