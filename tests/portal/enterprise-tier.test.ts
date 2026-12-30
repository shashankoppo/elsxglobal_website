import { describe, expect, it } from 'vitest';
import { filterPortalNav } from '@/lib/portal/nav';
import { planLooksEnterprise, rowsUnlockEnterprise } from '@/lib/portal/enterprise';
import { catalogServiceById } from '@/lib/portal/service-catalog';

describe('enterprise portal tier', () => {
  it('keeps the standard catalog and hides enterprise extras by default', () => {
    const shown = filterPortalNav(new Set(['commerce']), undefined, { showFullCatalog: true, enterprise: false });
    expect(shown.some((item) => item.href === '/portal/domains')).toBe(true);
    expect(shown.some((item) => item.href === '/portal/enterprise/sla')).toBe(false);
    expect(shown.some((item) => item.group === 'enterprise')).toBe(false);
  });

  it('adds enterprise desks without removing the standard catalog', () => {
    const shown = filterPortalNav(new Set(['commerce']), undefined, { showFullCatalog: true, enterprise: true });
    expect(shown.some((item) => item.href === '/portal/domains')).toBe(true);
    expect(shown.some((item) => item.href === '/portal/enterprise/sla')).toBe(true);
    expect(shown.some((item) => item.href === '/portal/enterprise/audit')).toBe(true);
  });

  it('unlocks only from an enterprise-tier plan row', () => {
    expect(planLooksEnterprise('db-enterprise')).toBe(true);
    expect(planLooksEnterprise('vps-standard')).toBe(false);
    expect(rowsUnlockEnterprise([{ plan_id: 'db-enterprise', status: 'active' }])).toBe(true);
    expect(rowsUnlockEnterprise([{ plan_id: 'db-enterprise', status: 'pending' }])).toBe(false);
  });

  it('keeps the domains desk pointed at the real registrar backend', () => {
    const domains = catalogServiceById('domain-list');
    expect(domains?.existingDesk).toBe(true);
    expect(domains?.href).toBe('/portal/domains');
    expect(domains?.summary).toMatch(/\/api\/portal\/domains/);
  });
});
