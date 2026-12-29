import { describe, expect, it, vi } from 'vitest';
import { domainCheckoutHref, expandDomainSearch, listDomainTlds, tldForDomain } from '@/lib/domains/catalog';
import { normalizeRegistrarDnsInput } from '@/lib/domains/domainControl';
import { NameSiloClient } from '@/lib/domains/namesilo';
import { getPlan } from '@/lib/platform/plan-registry';

function client(reply: Record<string, unknown>) {
  const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ reply: { code: 300, detail: 'success', ...reply } })));
  const url = () => new URL(String((fetchImpl.mock.calls as unknown as Array<[string]>)[0][0]));
  return { api: new NameSiloClient({ apiKey: 'k' }, fetchImpl as unknown as typeof fetch), url };
}

describe('domain catalog', () => {
  it('prices extensions from the plan registry', () => {
    const com = listDomainTlds().find((row) => row.tld === '.com');
    expect(com?.pricePaise).toBe(getPlan('domain-com')?.price_annual_paise);
    expect(tldForDomain('brand.in')?.planId).toBe('domain-in');
  });

  it('expands a keyword across extensions and keeps the requested one first', () => {
    const results = expandDomainSearch('https://www.MyBrand.io/about');
    expect(results[0]).toBe('mybrand.io');
    expect(results).toContain('mybrand.com');
    expect(expandDomainSearch('brand', undefined, '.dev')[0]).toBe('brand.dev');
    expect(expandDomainSearch('one.com, two.in')).toEqual(['one.com', 'two.in']);
    expect(expandDomainSearch('-bad-')).toEqual([]);
  });

  it('builds checkout links with a clamped term', () => {
    expect(domainCheckoutHref('domain-com', 'a.com', 20, 'svc')).toBe('/vaulthost/checkout/?plan=domain-com&billing=annual&years=10&domain=a.com&renewal=svc');
  });
});

describe('registrar DNS and privacy', () => {
  it('normalizes DNS input', () => {
    const parsed = normalizeRegistrarDnsInput('example.com', { type: 'a', host: 'www.example.com', value: '192.0.2.1' });
    expect(parsed.ok && parsed.record.host).toBe('www');
    const root = normalizeRegistrarDnsInput('example.com', { type: 'TXT', host: '@', value: 'v=spf1 -all' });
    expect(root.ok && root.record.host).toBe('');
    expect(normalizeRegistrarDnsInput('example.com', { type: 'A', value: 'nope' }).ok).toBe(false);
  });

  it('calls the NameSilo DNS and privacy operations', async () => {
    const list = client({ resource_record: { record_id: 'abc', type: 'A', host: 'example.com', value: '192.0.2.1', ttl: '7207' } });
    expect((await list.api.listDnsRecords('example.com')).data?.[0].id).toBe('abc');

    const add = client({ record_id: 'new' });
    await add.api.saveDnsRecord('example.com', { type: 'MX', host: '', value: 'mx.example.net', distance: 5 });
    expect(add.url().pathname).toBe('/api/dnsAddRecord');
    expect(add.url().searchParams.get('rrdistance')).toBe('5');

    const update = client({ record_id: 'next' });
    await update.api.saveDnsRecord('example.com', { type: 'A', host: 'www', value: '192.0.2.2' }, 'abc');
    expect(update.url().pathname).toBe('/api/dnsUpdateRecord');
    expect(update.url().searchParams.get('rrid')).toBe('abc');

    const privacy = client({});
    await privacy.api.setPrivacy('example.com', false);
    expect(privacy.url().pathname).toBe('/api/removePrivacy');
  });

  it('reads nested nameserver replies', async () => {
    const info = client({ nameservers: { nameserver: ['NS1.example.net', 'ns2.example.net'] } });
    expect((await info.api.getDomainInfo('example.com')).data?.nameservers).toEqual(['ns1.example.net', 'ns2.example.net']);
  });
});
