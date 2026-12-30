import { describe, expect, it } from 'vitest';
import { filterPortalNav, PORTAL_NAV, portalNavExpandedByDefault, portalNavGroupForPath, searchPortalNav } from '@/lib/portal/nav';

describe('portal nav app gating', () => {
  it('always shows items without appId', () => {
    const enabled = new Set<string>();
    const home = filterPortalNav(enabled, 'overview', { showFullCatalog: true });
    expect(home.some((i) => i.href === '/portal')).toBe(true);
    expect(home.some((i) => i.href === '/portal/console')).toBe(true);
  });

  it('hides gated items when app disabled', () => {
    const enabled = new Set(['commerce', 'cloud', 'storage']);
    const cloud = filterPortalNav(enabled, 'compute', { showFullCatalog: false });
    expect(cloud.some((i) => i.href === '/portal/cloud')).toBe(true);
    expect(cloud.some((i) => i.href === '/portal/cloud/storage')).toBe(true);
    expect(cloud.some((i) => i.href === '/portal/cloud/workers')).toBe(false);
    expect(cloud.some((i) => i.href === '/portal/cloud/ai')).toBe(false);
    expect(cloud.some((i) => i.href === '/portal/cloud/cdn')).toBe(false);
  });

  it('shows AI and analytics when those apps enabled', () => {
    const enabled = new Set(['cloud', 'ai', 'analytics']);
    const cloud = filterPortalNav(enabled, 'compute', { showFullCatalog: false });
    expect(cloud.some((i) => i.href === '/portal/cloud/ai')).toBe(true);
    expect(filterPortalNav(enabled, 'observability', { showFullCatalog: false }).some((i) => i.href === '/portal/analytics')).toBe(true);
  });

  it('fail-closed when enabledIds is null', () => {
    const shown = filterPortalNav(null, undefined, { showFullCatalog: false });
    expect(shown.length).toBeLessThan(PORTAL_NAV.length);
    expect(shown.every((item) => !item.appId)).toBe(true);
    expect(shown.some((i) => i.href === '/portal/service')).toBe(true);
    expect(shown.some((i) => i.href === '/portal/cloud/storage')).toBe(false);
  });

  it('keeps hosting, billing, and deal rooms in separate groups', () => {
    expect(filterPortalNav(null, 'overview', { showFullCatalog: false }).some((i) => i.href === '/portal/service')).toBe(true);
    expect(filterPortalNav(new Set(['commerce']), 'billing', { showFullCatalog: false }).some((i) => i.href === '/portal/invoice')).toBe(true);
    expect(filterPortalNav(new Set(['deal_room']), 'work', { showFullCatalog: false }).some((i) => i.href === '/portal/deal-room')).toBe(true);
    expect(filterPortalNav(null, 'work', { showFullCatalog: false }).some((i) => i.href === '/portal/data-room')).toBe(false);
    expect(filterPortalNav(new Set(['partners']), 'work', { showFullCatalog: false }).some((i) => i.href === '/portal/partners/infra')).toBe(true);
    expect(filterPortalNav(new Set(['vdr']), 'work', { showFullCatalog: false }).some((i) => i.href === '/portal/vdr')).toBe(true);
    expect(filterPortalNav(null, 'billing', { showFullCatalog: false }).some((i) => i.href === '/portal/licenses')).toBe(true);
    expect(portalNavGroupForPath('/portal/deal-room/abc')).toBe('work');
    expect(portalNavGroupForPath('/portal/vdr')).toBe('work');
    expect(portalNavGroupForPath('/portal/licenses')).toBe('billing');
    expect(searchPortalNav('invoice', new Set(['commerce']), { showFullCatalog: false }).some((i) => i.href === '/portal/invoice')).toBe(true);
    expect(searchPortalNav('vaultvdr', null, { showFullCatalog: false }).some((i) => i.href === '/portal/vdr')).toBe(false);
    expect(searchPortalNav('vaultvdr', new Set(['vdr']), { showFullCatalog: false }).some((i) => i.href === '/portal/vdr')).toBe(true);
    expect(portalNavExpandedByDefault('overview', 'overview')).toBe(true);
    expect(portalNavExpandedByDefault('compute', 'overview')).toBe(false);
    expect(portalNavExpandedByDefault('compute', 'compute')).toBe(true);
  });
});
