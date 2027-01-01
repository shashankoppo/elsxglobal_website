import { describe, expect, it, vi } from 'vitest';
import { NameSiloClient } from '@/lib/domains/namesilo';
import { registrarCapabilities } from '@/lib/domains/registrarCapabilities';
import {
  authCodeActionLabel,
  authCodeNeedsUnlock,
  canMutateRegistrar,
  deskHonesty,
  isDomainDeskLeaf,
  lockLabel,
  parseNameserverInput,
  recordedExpiry,
  registrarProviderLabel,
  mutationBlockReason,
  renewCheckoutReady,
  transferStatusLabel,
} from '@/lib/domains/lifecycleDesk';
import { publicDomainOperation } from '@/lib/domains/domainControl';

function jsonResponse(reply: Record<string, unknown>) {
  return new Response(JSON.stringify({ reply }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

describe('domain lifecycle desk helpers', () => {
  it('never invents an expiry and keeps reseller honesty', () => {
    expect(recordedExpiry(null, null)).toBeNull();
    expect(recordedExpiry('', '2027-01-01')).toBeNull();
    expect(recordedExpiry('2028-04-01', '2027-01-01')).toBe('2028-04-01');
    expect(deskHonesty('namesilo')).toMatch(/reseller/);
    expect(deskHonesty('namesilo')).not.toMatch(/ICANN registrar/i);
    expect(registrarProviderLabel('namecheap')).toBe('Registrar partner');
    expect(registrarProviderLabel('resellerclub')).toBe('Registrar partner');
    expect(lockLabel(null)).toBe('Unknown');
    expect(isDomainDeskLeaf('settings')).toBe(true);
    expect(isDomainDeskLeaf('ssl')).toBe(false);
    expect(transferStatusLabel('awaiting_payment')).toBe('Awaiting payment');
  });

  it('validates nameservers before a registrar write', () => {
    expect(parseNameserverInput('ns1.example.net').ok).toBe(false);
    expect(parseNameserverInput('ns1.example.net ns2.example.net')).toEqual({
      ok: true,
      hosts: ['ns1.example.net', 'ns2.example.net'],
    });
    expect(parseNameserverInput('not a host, also bad').ok).toBe(false);
  });

  it('gates mutations and transfer-out by registrar path', () => {
    expect(canMutateRegistrar({ connected: false, registered: true })).toBe(false);
    expect(canMutateRegistrar({ connected: true, registered: true })).toBe(true);
    expect(mutationBlockReason({ connected: false, registered: true, manageable: false })).toBe('An operator seat is required to change this domain.');
    expect(mutationBlockReason({ connected: false, registered: true })).toMatch(/Registrar credentials are missing/);
    expect(authCodeNeedsUnlock('namesilo', true)).toBe(true);
    expect(authCodeNeedsUnlock('resellerclub', true)).toBe(false);
    expect(authCodeActionLabel(registrarCapabilities('namesilo'))).toBe('Email transfer code');
    expect(authCodeActionLabel(registrarCapabilities('resellerclub'))).toBe('Get transfer code');
    expect(registrarCapabilities('namecheap')['email-auth-code'].supported).toBe(false);
    expect(renewCheckoutReady('domain-com', [{ years: 1, paise: 99900 }])).toBe(true);
    expect(renewCheckoutReady('domain-com', [])).toBe(false);
  });
});

describe('mocked NameSilo lock, nameserver, auth-code, renew, and transfer probes', () => {
  it('locks, unlocks, and updates nameservers against a mocked NameSilo sandbox', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      const href = String(url);
      if (href.includes('domainLock')) return jsonResponse({ code: '300', detail: 'success' });
      if (href.includes('domainUnlock')) return jsonResponse({ code: '300', detail: 'success' });
      if (href.includes('changeNameServers')) return jsonResponse({ code: '300', detail: 'success' });
      return jsonResponse({ code: '300', detail: 'success' });
    });
    const client = new NameSiloClient({ apiKey: 'sandbox-key', sandbox: true }, fetchImpl as unknown as typeof fetch);
    expect((await client.setDomainLock('example.com', true)).ok).toBe(true);
    expect((await client.setDomainLock('example.com', false)).ok).toBe(true);
    expect((await client.changeNameServers('example.com', ['ns1.example.net', 'ns2.example.net'])).ok).toBe(true);
    const urls = fetchImpl.mock.calls.map((call) => String(call[0]));
    expect(urls.every((url) => url.startsWith('https://sandbox.namesilo.com/api/'))).toBe(true);
    expect(urls.some((url) => url.includes('www.namesilo.com'))).toBe(false);
  });

  it('emails the NameSilo auth code and renews without printing the code on the public audit row', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      const href = String(url);
      if (href.includes('retrieveAuthCode')) return jsonResponse({ code: '300', detail: 'success' });
      if (href.includes('renewDomain')) return jsonResponse({ code: '300', detail: 'success', domain: 'example.com', order_amount: '9.99' });
      if (href.includes('checkTransferAvailability')) {
        return jsonResponse({ code: '300', detail: 'success', available: { domain: 'inbound.com' } });
      }
      if (href.includes('transferDomain')) return jsonResponse({ code: '300', detail: 'success', domain: 'inbound.com', order_amount: '8.99' });
      return jsonResponse({ code: '300', detail: 'success' });
    });
    const client = new NameSiloClient({ apiKey: 'sandbox-key', sandbox: true }, fetchImpl as unknown as typeof fetch);
    expect((await client.emailAuthCode('example.com')).ok).toBe(true);
    expect((await client.renewDomain('example.com', 1)).ok).toBe(true);
    expect((await client.checkTransferAvailability('inbound.com')).data?.transferable).toBe(true);
    expect((await client.transferDomain('inbound.com', 'secret-auth')).ok).toBe(true);
    const publicRow = publicDomainOperation({
      id: '1',
      domain: 'inbound.com',
      operation: 'transfer-request',
      status: 'pending',
      auth_code: 'secret-auth',
    });
    expect(JSON.stringify(publicRow)).not.toContain('secret-auth');
    const urls = fetchImpl.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes('retrieveAuthCode'))).toBe(true);
    expect(urls.some((url) => url.includes('renewDomain'))).toBe(true);
    expect(urls.every((url) => url.includes('sandbox.namesilo.com'))).toBe(true);
  });
});
