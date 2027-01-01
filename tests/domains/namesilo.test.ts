import { describe, expect, it, vi } from 'vitest';
import { NameSiloClient, normalizeDomainName } from '@/lib/domains/namesilo';
import { assertDomainCheckout, registrarReadiness } from '@/lib/domains/registrarDesk';

function jsonResponse(reply: Record<string, unknown>) {
  return new Response(JSON.stringify({ reply }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('NameSilo client', () => {
  it('normalizes domains and never puts the API key in the error text', async () => {
    expect(normalizeDomainName(' HTTPS://WWW.Example.COM/path ')).toBe('example.com');
    const fetchImpl = vi.fn(async () => jsonResponse({ code: '110', detail: 'Invalid API key secret-key-value' }));
    const client = new NameSiloClient({ apiKey: 'secret-key-value' }, fetchImpl as unknown as typeof fetch);
    const balance = await client.getAccountBalance();
    expect(balance.ok).toBe(false);
    expect(balance.detail).not.toContain('secret-key-value');
    const called = String((fetchImpl.mock.calls as unknown as Array<[string]>)[0]?.[0] || '');
    expect(called).toContain('https://www.namesilo.com/api/getAccountBalance');
    expect(called).toContain('key=secret-key-value');
  });

  it('reads available, unavailable, and premium rows from one availability reply', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        code: 300,
        detail: 'success',
        available: [{ domain: 'free-name.com', price: '9.99', premium: 0 }],
        unavailable: { domain: 'taken-name.com' },
        invalid: { domain: 'bad name.com' },
      })
    );
    const client = new NameSiloClient({ apiKey: 'k', sandbox: true }, fetchImpl as unknown as typeof fetch);
    const checked = await client.checkAvailability(['free-name.com', 'taken-name.com']);
    expect(String((fetchImpl.mock.calls as unknown as Array<[string]>)[0]?.[0] || '')).toContain('https://sandbox.namesilo.com/api/checkRegisterAvailability');
    expect(checked.data).toEqual([
      { domain: 'free-name.com', available: true, premium: false, invalid: false },
      { domain: 'taken-name.com', available: false, premium: false, invalid: false },
    ]);
  });

  it('retries availability one domain at a time when a bulk check fails', async () => {
    const names = Array.from({ length: 9 }, (_, index) => `name-${index}.com`);
    const fetchImpl = vi.fn(async (url: string) => {
      const href = String(url);
      const requested = decodeURIComponent(href.split('domains=')[1] || '').split(',').filter(Boolean);
      if (requested.length > 1) {
        return jsonResponse({ code: '280', detail: 'bulk timeout' });
      }
      return jsonResponse({
        code: 300,
        detail: 'success',
        available: requested[0] === 'name-0.com' ? [{ domain: 'name-0.com', premium: 0 }] : [],
        unavailable: requested[0] === 'name-0.com' ? [] : { domain: requested[0] },
      });
    });
    const client = new NameSiloClient({ apiKey: 'k', sandbox: true }, fetchImpl as unknown as typeof fetch);
    const checked = await client.checkAvailability(names);
    expect(checked.ok).toBe(true);
    expect(checked.data).toHaveLength(9);
    expect(checked.data?.[0]).toEqual({ domain: 'name-0.com', available: true, premium: false, invalid: false });
    expect(checked.data?.[1]?.available).toBe(false);
    expect(fetchImpl.mock.calls.length).toBeGreaterThan(1);
  });

  it('treats 301 and 302 as successful registration and turns registrar auto-renew off', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ code: '301', detail: 'success', domain: 'example.com', order_amount: '8.99' }));
    const client = new NameSiloClient({ apiKey: 'k' }, fetchImpl as unknown as typeof fetch);
    const registered = await client.registerDomain('example.com', 1);
    expect(registered.ok).toBe(true);
    expect(registered.code).toBe('301');
    const called = String((fetchImpl.mock.calls as unknown as Array<[string]>)[0]?.[0] || '');
    expect(called).toContain('auto_renew=0');
    expect(called).toContain('private=1');
  });
});

describe('registrar readiness and checkout gate', () => {
  it('does not call NameSilo live until purchasing is enabled and the key is saved', () => {
    expect(registrarReadiness({ domains_enabled: true, domains_provider: 'namesilo' }).live).toBe(false);
    expect(registrarReadiness({ domains_enabled: true, domains_provider: 'namesilo', domains_api_key: 'k' }).live).toBe(true);
    expect(registrarReadiness({ domains_enabled: true, domains_provider: 'namecheap', namecheap_api_user: 'u', namecheap_api_key: 'k' }).live).toBe(true);
    expect(registrarReadiness({ domains_enabled: true, domains_provider: 'namecheap' }).live).toBe(false);
    expect(registrarReadiness({ domains_enabled: true, domains_provider: 'resellerclub', domains_api_key: 'k', domains_reseller_id: '1' }).live).toBe(false);
    expect(registrarReadiness({
      domains_enabled: true,
      domains_provider: 'resellerclub',
      domains_api_key: 'k',
      domains_reseller_id: '1',
      domains_customer_id: '2',
      domains_reg_contact_id: '3',
      domains_admin_contact_id: '4',
      domains_tech_contact_id: '5',
      domains_billing_contact_id: '6',
      domains_nameservers: 'ns1.example.net,ns2.example.net',
    }).live).toBe(true);
  });

  it('requires the catalog TLD before payment', async () => {
    const gate = await assertDomainCheckout({ planId: 'domain-com', domain: 'example.net' });
    expect(gate.ok).toBe(false);
    if (!gate.ok) expect(gate.status).toBe(400);
  });

  it('blocks domain checkout while the registrar is not live', async () => {
    const gate = await assertDomainCheckout({
      planId: 'domain-com',
      domain: 'example.com',
      admin: {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: {}, error: null }),
            }),
          }),
        }),
      },
    });
    expect(gate.ok).toBe(false);
    if (!gate.ok) expect(gate.status).toBe(503);
  });
});
