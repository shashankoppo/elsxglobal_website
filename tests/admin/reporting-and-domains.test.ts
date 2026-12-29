import { describe, expect, it } from 'vitest';
import { inferDesk } from '@/lib/admin/deskFilters';
import { fillTimeline, LOG_SOURCES, redactLog, sourcesFor } from '@/lib/admin/platformLogs';
import { changePct, pickGrain, resolveRange } from '@/lib/admin/reportRange';
import { listDomainTlds } from '@/lib/domains/catalog';
import { domainSale, extensionEconomics, priceForMargin, sumSales, termCost } from '@/lib/domains/economics';
import { normalizePolicy, normalizeRateOverride } from '@/lib/domains/pricing';

const now = Date.parse('2026-12-30T10:00:00+05:30');

describe('report ranges', () => {
  it('resolves ranges in India time with a matching previous period', () => {
    const r = resolveRange({ range: '7d' }, now);
    expect(new Date(r.from!).toISOString()).toBe('2026-12-23T18:30:00.000Z');
    expect(r.prevTo).toBe(r.from);
    expect(r.from! - r.prevFrom!).toBe(r.to - r.from!);
    expect(resolveRange({ range: 'all' }, now).from).toBeNull();
    expect(new Date(resolveRange({ range: 'lm' }, now).from!).toISOString()).toBe('2026-10-31T18:30:00.000Z');
  });
  it('keeps charts readable', () => {
    expect(pickGrain('hour', now - 365 * 86_400_000, now)).toBe('week');
    expect(changePct(150, 100)).toBe(50);
    expect(changePct(10, 0)).toBeNull();
  });
});

describe('log explorer', () => {
  it('hides secrets and respects roles', () => {
    expect(redactLog({ a: 1, nested: { api_key: 'x' } })).toEqual({ a: 1, nested: { api_key: '[hidden]' } });
    expect(sourcesFor('master')).toHaveLength(LOG_SOURCES.length);
    expect(sourcesFor('support_admin').some((s) => s.id === 'logins')).toBe(false);
    for (const s of LOG_SOURCES) expect(JSON.stringify(s)).not.toMatch(/t\.(auth_code|payload|body|html|token|key_hash)\b/);
  });
  it('fills quiet periods', () => {
    const r = resolveRange({ range: '7d' }, now);
    const out = fillTimeline([{ t: '2026-12-30T00:00', total: 3, errors: 1 }], 'day', r.from, r.to);
    expect(out).toHaveLength(7);
    expect(out[6].total).toBe(3);
    expect(out[0].total).toBe(0);
  });
});

describe('domain economics', () => {
  const tld = listDomainTlds()[0];
  const row = normalizeRateOverride(tld, { costRegisterPaise: 80000, costRenewPaise: 90000, costTransferPaise: 70000 });
  it('prices terms and margins', () => {
    expect(termCost(row, 'register', 2)).toBe(170000);
    expect(termCost(row, 'renew', 3)).toBe(270000);
    expect(priceForMargin(80000, 2000)).toBe(100000);
    expect(extensionEconomics(tld, row, normalizePolicy({})).renew.cost).toBe(90000);
  });
  it('counts wallet credit as revenue and excludes tax', () => {
    const sale = domainSale({ id: 'o', status: 'active', total: 2160, tax_amount: 360, subtotal: 2000, notes: JSON.stringify({ term_years: 2, credit_applied: 200 }) }, tld, row, 's');
    expect(sale.netPaise).toBe(200000);
    expect(sale.profitPaise).toBe(30000);
    expect(sumSales([sale, { ...sale, paid: false }]).orders).toBe(1);
  });
});

describe('inferred list filters', () => {
  it('derives filters without exposing secrets', () => {
    const rows = [{ id: '1', name: 'a', status: 'active', created_at: '2026-12-01', amount_paise: 50000, api_key: 'k' }];
    const d = inferDesk(rows);
    expect(d.facets.map((f) => f.key)).toContain('status');
    expect(d.amount!(rows[0])).toBe(500);
    expect(d.columns.map((c) => c.label)).not.toContain('api_key');
    expect(d.search(rows[0], 'k')).toBe(false);
  });
});
