import { describe, expect, it } from 'vitest';
import { filterPortalNav, PORTAL_NAV } from '@/lib/portal/nav';

describe('portal nav app gating', () => {
  it('always shows items without appId', () => {
    const enabled = new Set<string>();
    const core = filterPortalNav(enabled, 'core');
    expect(core.some((i) => i.href === '/portal')).toBe(true);
  });

  it('hides gated items when app disabled', () => {
    const enabled = new Set(['commerce', 'cloud']);
    const cloud = filterPortalNav(enabled, 'cloud');
    expect(cloud.some((i) => i.href === '/portal/cloud')).toBe(true);
    expect(cloud.some((i) => i.href === '/portal/cloud/ai')).toBe(false);
    expect(cloud.some((i) => i.href === '/portal/cloud/cdn')).toBe(false);
  });

  it('shows AI and analytics when those apps enabled', () => {
    const enabled = new Set(['cloud', 'ai', 'analytics']);
    const cloud = filterPortalNav(enabled, 'cloud');
    expect(cloud.some((i) => i.href === '/portal/cloud/ai')).toBe(true);
    expect(cloud.some((i) => i.href === '/portal/analytics')).toBe(true);
  });

  it('fail-open when enabledIds is null', () => {
    expect(filterPortalNav(null).length).toBe(PORTAL_NAV.length);
  });
});
