import { describe, expect, it } from 'vitest';
import { SOP_REGISTRY, getSopDefinition, listSopDefinitions } from '@/lib/modules/sops';

describe('SOP registry', () => {
  it('has unique slugs and at least one human gate', () => {
    const slugs = SOP_REGISTRY.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(SOP_REGISTRY.some((s) => s.steps.some((st) => st.isHumanGate))).toBe(true);
  });

  it('links reseller SOPs to KB where applicable', () => {
    expect(getSopDefinition('sop-reseller-authorize')?.kbSlug).toBe('reseller-console-guide');
    expect(getSopDefinition('sop-reseller-api-spend-caps')?.audience).toBe('reseller');
    expect(getSopDefinition('sop-reseller-brand-portal-chrome')?.kbSlug).toBe(
      'reseller-brand-portal-chrome'
    );
    expect(getSopDefinition('sop-marketplace-enable-module')?.kbSlug).toBe(
      'marketplace-enable-modules'
    );
  });

  it('filters by category', () => {
    const billing = listSopDefinitions({ category: 'billing' });
    expect(billing.every((s) => s.category === 'billing')).toBe(true);
    expect(billing.length).toBeGreaterThan(0);
  });
});
