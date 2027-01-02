import { describe, expect, it } from 'vitest';
import {
  appIdForPortalPath,
  categoriesFromOwnedRows,
  entitledAppIds,
  intersectEnabledApps,
  openPaidDesks,
  planIdsFromOwnedRows,
} from '@/lib/portal/entitlements';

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

  it('unlocks a paid tunnel desk from the plan name when plan_id was not stored', () => {
    const rows = [{ plan_id: null, plan_name: 'Tunnel Starter', tier: 'starter' }];
    expect(planIdsFromOwnedRows(rows)).toEqual(['tunnel-starter']);
    expect(categoriesFromOwnedRows(rows).has('tunnels')).toBe(true);
    const ids = entitledAppIds({
      planIds: planIdsFromOwnedRows(rows),
      categories: categoriesFromOwnedRows(rows),
    });
    expect(ids.has('tunnel')).toBe(true);
    expect(ids.has('cloud')).toBe(true);
    expect(ids.has('workers')).toBe(false);
  });

  it('keeps a paid desk open when the platform catalog hid the unpaid module', () => {
    const entitled = entitledAppIds({ planIds: ['tunnel-starter'] });
    const allowed = openPaidDesks(['commerce', 'cloud', 'workers'], entitled);
    expect(allowed.has('tunnel')).toBe(true);
    expect(allowed.has('workers')).toBe(false);
    expect(allowed.has('commerce')).toBe(true);
  });

  it('maps paid desks to the matching app id', () => {
    expect(appIdForPortalPath('/portal/cloud/storage/')).toBe('storage');
    expect(appIdForPortalPath('/portal/cloud/database')).toBe('database');
    expect(appIdForPortalPath('/portal/reseller')).toBe('reseller');
    expect(appIdForPortalPath('/portal/partners')).toBeNull();
    expect(appIdForPortalPath('/portal/partners/ops')).toBe('partners');
    expect(appIdForPortalPath('/portal/service')).toBeNull();
    expect(appIdForPortalPath('/portal/desk/waf')).toBe('waf');
    expect(appIdForPortalPath('/portal/desk/waf/rules')).toBe('waf');
    expect(appIdForPortalPath('/portal/desk/durable-objects')).toBe('cloud');
    expect(appIdForPortalPath('/portal/zero-trust')).toBe('tunnel');
    expect(appIdForPortalPath('/portal/desk/gateway')).toBe('tunnel');
    expect(appIdForPortalPath('/portal/cloud/git')).toBe('pages');
    expect(appIdForPortalPath('/portal/cloud/automation')).toBe('cloud');
  });
});
