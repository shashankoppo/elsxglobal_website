import { describe, expect, it } from 'vitest';
import { appIdForPortalPath, entitledAppIds, intersectEnabledApps } from '@/lib/portal/entitlements';

describe('customer portal entitlements', () => {
  it('keeps account desks open and hides unpaid cloud modules', () => {
    const ids = entitledAppIds({ planIds: ['vps-standard'] });
    expect(ids.has('commerce')).toBe(true);
    expect(ids.has('support')).toBe(true);
    expect(ids.has('storage')).toBe(false);
    expect(ids.has('cdn')).toBe(false);
    expect(ids.has('reseller')).toBe(false);
    expect(ids.has('cloud')).toBe(false);
  });

  it('unlocks only the purchased cloud category', () => {
    const ids = entitledAppIds({ planIds: ['storage-starter'] });
    expect(ids.has('cloud')).toBe(true);
    expect(ids.has('storage')).toBe(true);
    expect(ids.has('workers')).toBe(false);
    expect(ids.has('waf')).toBe(false);
  });

  it('does not treat a missing app load as a full catalog', () => {
    const allowed = intersectEnabledApps(['commerce', 'cloud', 'storage', 'cdn'], entitledAppIds({ planIds: [] }));
    expect(allowed.has('commerce')).toBe(true);
    expect(allowed.has('storage')).toBe(false);
    expect(allowed.has('cdn')).toBe(false);
  });

  it('maps paid desks to the matching app id', () => {
    expect(appIdForPortalPath('/portal/cloud/storage/')).toBe('storage');
    expect(appIdForPortalPath('/portal/cloud/database')).toBe('database');
    expect(appIdForPortalPath('/portal/reseller')).toBe('reseller');
    expect(appIdForPortalPath('/portal/partners')).toBeNull();
    expect(appIdForPortalPath('/portal/partners/ops')).toBe('partners');
    expect(appIdForPortalPath('/portal/service')).toBeNull();
  });
});
