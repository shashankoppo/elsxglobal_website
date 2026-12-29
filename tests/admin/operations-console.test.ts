import { describe, expect, it } from 'vitest';
import { ADMIN_NAV } from '@/lib/admin/nav';
import { ADMIN_HUBS, buildNavHubs, findNavHub } from '@/lib/admin/navHubs';
import { filterAdminNav } from '@/lib/admin/access';
import { EMPTY_FILTERS, applyDeskFilters, csvCell, facetOptions, normalizeFilters, rangeBounds } from '@/lib/admin/deskFilters';
import { ADMIN_ACTION_PERMISSIONS, canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import { OPS_ACTIONS, canWriteEntity, cleanTags, dispatchOpsAction } from '@/lib/admin/operations';

describe('admin menu hubs', () => {
  it('places every desk in exactly one hub', () => {
    const ids = ADMIN_NAV.flatMap((s) => s.items.map((i) => i.id)).sort();
    const hubbed = ADMIN_HUBS.flatMap((g) => g.hubs.flatMap((h) => h.items)).sort();
    expect(hubbed).toEqual(ids);
  });

  it('respects role visibility', () => {
    const groups = buildNavHubs(filterAdminNav('support_admin'));
    expect(findNavHub(groups, 'tickets')?.hub.id).toBe('support');
    expect(findNavHub(groups, 'settings-payment')).toBeNull();
  });
});

describe('desk filters', () => {
  const now = new Date(2026, 11, 29, 12);
  const rows = [
    { id: 1, at: new Date(2026, 11, 29, 9).toISOString(), total: 100, plan: 'a' },
    { id: 2, at: new Date(2026, 11, 1).toISOString(), total: 500, plan: 'b' },
    { id: 3, at: new Date(2026, 10, 1).toISOString(), total: 300, plan: 'a' },
  ];
  const cfg = {
    date: (r: (typeof rows)[0]) => r.at,
    amount: (r: (typeof rows)[0]) => r.total,
    facets: [{ key: 'plan', label: 'Plan', value: (r: (typeof rows)[0]) => r.plan }],
    sorts: [{ key: 'total', label: 'Total', value: (r: (typeof rows)[0]) => r.total }],
  };
  const run = (patch: object) => applyDeskFilters(rows, { ...EMPTY_FILTERS, ...patch }, cfg, now).map((r) => r.id);

  it('filters by date, facet, and amount', () => {
    expect(run({ range: 'today' })).toEqual([1]);
    expect(run({ range: 'month' })).toEqual([1, 2]);
    expect(run({ range: 'custom', from: '2026-11-01', to: '2026-11-30' })).toEqual([3]);
    expect(run({ facets: { plan: 'a' } })).toEqual([1, 3]);
    expect(run({ min: '200', max: '400' })).toEqual([3]);
    expect(rangeBounds({ range: 'all', from: '', to: '' })).toBeNull();
  });

  it('sorts and counts facets', () => {
    expect(run({ sort: 'total', dir: 'desc' })).toEqual([2, 3, 1]);
    expect(run({ sort: 'total', dir: 'asc' })).toEqual([1, 3, 2]);
    expect(facetOptions(rows, cfg.facets[0])[0]).toMatchObject({ value: 'a', count: 2 });
  });

  it('sanitizes stored filters and CSV cells', () => {
    expect(normalizeFilters({ range: 'bogus', facets: { a: 1, b: 'x' } })).toMatchObject({ range: 'all', facets: { b: 'x' } });
    expect(csvCell('=cmd()')).toBe(`"'=cmd()"`);
    expect(csvCell(-5)).toBe('"-5"');
  });
});

describe('admin operations permissions', () => {
  it('maps every operations action', () => {
    for (const a of OPS_ACTIONS) expect(ADMIN_ACTION_PERMISSIONS[a], a).toBeTruthy();
    expect(canPerformAdminAction('readonly_admin', 'notify-customers')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'set-purchases-open')).toBe(false);
  });

  it('limits record edits by role', async () => {
    expect(canWriteEntity('readonly_admin', 'order')).toBe(false);
    expect(canWriteEntity('support_admin', 'ticket')).toBe(true);
    expect(canWriteEntity('support_admin', 'invoice')).toBe(false);
    const r = await dispatchOpsAction({ action: 'save-ops-task', payload: { title: 'abc' }, user: { id: 'u' }, role: 'readonly_admin', log: async () => {} });
    expect(r.status).toBe(403);
    const n = await dispatchOpsAction({ action: 'notify-customers', payload: { title: 'abc', message: 'hello', audience: 'all' }, user: { id: 'u' }, role: 'support_admin', log: async () => {} });
    expect(n.status).toBe(403);
  });

  it('cleans tags', () => {
    expect(cleanTags(['VIP', 'vip', '<b>', ''])).toEqual(['vip', 'b']);
  });
});
