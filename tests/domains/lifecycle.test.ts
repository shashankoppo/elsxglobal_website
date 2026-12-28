import { describe, expect, it, vi } from 'vitest';
import { domainLifecycle, domainLifecycleLabel } from '@/lib/domains/lifecycle';
import { NameSiloClient } from '@/lib/domains/namesilo';
import { publicDomainOperation } from '@/lib/domains/domainControl';
import { fetchRegistryRdap } from '@/lib/domains/rdapLookup';

function jsonResponse(reply: Record<string, unknown>) {
  return new Response(JSON.stringify({ reply }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('domain lifecycle labels', () => {
  it('maps registrar expiry into operational states without inventing EPP grace periods', () => {
    const now = Date.parse('2026-12-29T00:00:00.000Z');
    expect(domainLifecycle({ registrarStatus: 'staff' })).toBe('pending_registration');
    expect(domainLifecycle({ registrarStatus: 'registered', expires: '2027-12-29', now })).toBe('active');
    expect(domainLifecycle({ registrarStatus: 'registered', expires: '2027-01-10', now })).toBe('expiring_soon');
    expect(domainLifecycle({ registrarStatus: 'registered', expires: '2026-12-01', now })).toBe('expired');
    expect(domainLifecycle({ registrarStatus: 'renew_failed' })).toBe('renew_failed');
    expect(domainLifecycleLabel('expiring_soon')).toContain('30 days');
  });
});

describe('NameSilo lock and transfer helpers', () => {
  it('treats already-locked and already-unlocked as success', async () => {
    const fetchImpl = async (url: string) => {
      if (String(url).includes('domainLock')) return jsonResponse({ code: '252', detail: 'Domain already locked' });
      return jsonResponse({ code: '253', detail: 'Domain already unlocked' });
    };
    const client = new NameSiloClient({ apiKey: 'k' }, fetchImpl as unknown as typeof fetch);
    expect((await client.setDomainLock('example.com', true)).ok).toBe(true);
    expect((await client.setDomainLock('example.com', false)).ok).toBe(true);
  });

  it('keeps registrar auto-renew off on transfer and never returns the auth code from the public audit row', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ code: '300', detail: 'success', domain: 'example.com', order_amount: '8.99' }));
    const client = new NameSiloClient({ apiKey: 'k' }, fetchImpl as unknown as typeof fetch);
    const transferred = await client.transferDomain('example.com', 'auth-code-1');
    expect(transferred.ok).toBe(true);
    const called = String((fetchImpl.mock.calls as unknown as Array<[string]>)[0]?.[0] || '');
    expect(called).toContain('auto_renew=0');
    expect(called).toContain('transferDomain');
    const publicRow = publicDomainOperation({
      id: '1',
      domain: 'example.com',
      operation: 'transfer-request',
      status: 'pending',
      auth_code: 'secret-auth',
    });
    expect(JSON.stringify(publicRow)).not.toContain('secret-auth');
    expect('auth_code' in publicRow).toBe(false);
  });
});

describe('registry RDAP bootstrap', () => {
  it('queries the IANA RDAP base for the TLD and does not call rdap.org', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url).includes('data.iana.org/rdap/dns.json')) {
        return new Response(JSON.stringify({ services: [[['com'], ['https://rdap.verisign.com/com/v1/']]] }), { status: 200 });
      }
      return new Response(JSON.stringify({ ldhName: 'EXAMPLE.COM', status: ['client transfer prohibited'] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchImpl);
    const result = await fetchRegistryRdap('example.com');
    expect(result.ok).toBe(true);
    const urls = fetchImpl.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes('rdap.org'))).toBe(false);
    expect(urls.some((url) => url.includes('rdap.verisign.com/com/v1/domain/example.com'))).toBe(true);
    vi.unstubAllGlobals();
  });
});
