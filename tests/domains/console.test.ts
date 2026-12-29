import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { parseForward } from '@/lib/domains/advanced';
import { buildDomainAnalytics, parseCsv, parseZoneFile, toCsv, toZoneFile } from '@/lib/domains/analytics';
import { DOMAIN_API_ENDPOINTS, matchDomainEndpoint } from '@/lib/domains/apiCatalog';
import { blockedDomainTerm, buildPriceBook, effectiveAccountPolicy, normalizeAccountPolicy, normalizePolicy, purchaseBlockReason } from '@/lib/domains/pricing';
import { detectDrift } from '@/lib/domains/sync';

describe('domain console', () => {
  it('routes every documented API endpoint to a handler', () => {
    const src = readFileSync(resolve(process.cwd(), 'lib/domains/publicApi.ts'), 'utf8');
    for (const e of DOMAIN_API_ENDPOINTS) {
      expect(src).toContain(`case '${e.method} ${e.path}':`);
      const segs = e.path ? e.path.split('/').map((s) => (s.startsWith('{') ? 'x.com' : s)) : [];
      expect(matchDomainEndpoint(e.method, segs)).toBe(e);
    }
    expect(matchDomainEndpoint('POST', ['a.com', 'dns', 'import'])?.path).toBe('{domain}/dns/import');
  });

  it('round-trips zone files and CSV', () => {
    const records = [
      { type: 'A', host: '@', value: '203.0.113.1', ttl: 3600 },
      { type: 'MX', host: '@', value: 'mx.example.net', ttl: 3600, distance: 10 },
      { type: 'TXT', host: '_dmarc', value: 'v=DMARC1; p=none;', ttl: 3600 },
    ];
    const parsed = parseZoneFile('example.com', toZoneFile('example.com', records));
    expect(parsed.skipped).toEqual([]);
    expect(parsed.records.map((r) => [r.type, r.host, r.value])).toEqual(records.map((r) => [r.type, r.host, r.value]));
    expect(parseCsv(toCsv([['a', 'b,"c"']]))).toEqual([['a', 'b,"c"']]);
  });

  it('summarizes a portfolio', () => {
    const now = Date.parse('2026-06-01T00:00:00Z');
    const a = buildDomainAnalytics([{ id: '1', domain: 'a.com', lifecycle: 'active', expires: '2026-06-20', createdAt: '2026-05-01', locked: true, privacy: false, autoRenew: true, nameservers: ['ns1.dnsowl.com'], checkedAt: '2026-05-31T12:00:00Z', renewalPaise: 100 }],
      [{ operation: 'lock', status: 'completed', created_at: '2026-05-31' }, { operation: 'lock', status: 'failed', created_at: '2026-05-31' }], now);
    expect(a.extensions[0].key).toBe('.com');
    expect(a.expiry[1].count).toBe(1);
    expect(a.sync.fresh).toBe(1);
    expect(a.successRate).toBe(50);
  });

  it('applies sales controls and expiring account pricing', () => {
    const policy = normalizePolicy({ salesPaused: true, blockedTerms: ['paypal'] });
    const book = buildPriceBook({ policy });
    expect(purchaseBlockReason(book, book.rates[0], 'register')).toMatch(/paused/);
    expect(purchaseBlockReason(book, book.rates[0], 'renew')).toBeNull();
    expect(blockedDomainTerm('my-paypal.com', policy)).toBe('paypal');
    const acct = normalizeAccountPolicy('u', { discountBps: 1000, apiBlocked: true, expiresAt: '2020-01-01', customRates: { 'domain-com': 50000 } });
    const lapsed = effectiveAccountPolicy(acct);
    expect(lapsed.discountBps).toBe(0);
    expect(lapsed.apiBlocked).toBe(true);
    expect(buildPriceBook({ account: acct }).rates.find((r) => r.planId === 'domain-com')?.renewPaise).toBe(50000);
  });

  it('validates forwarding and detects drift', () => {
    expect(parseForward({ url: 'example.org/path' })).toMatchObject({ protocol: 'https', address: 'example.org/path', method: '301' });
    expect(parseForward({ url: 'javascript:alert(1)' })).toBeNull();
    const before = { provider: 'namesilo', status: 'registered' as const, expires: '2027-01-01', locked: true, privacy: true, nameservers: ['a.ns.io', 'b.ns.io'], checked_at: '' };
    expect(detectDrift(before, { domain: 'x.com', status: 'Active', created: '', expires: '2027-01-01', locked: false, privacy: true, nameservers: ['b.ns.io', 'a.ns.io'] })).toEqual(['Transfer lock turned off']);
  });
});
