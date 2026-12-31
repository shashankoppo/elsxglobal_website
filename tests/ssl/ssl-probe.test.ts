import { describe, expect, it } from 'vitest';
import { handshakeHostname } from '@/lib/hostnames/tls';
import { lookupHostnameDns } from '@/lib/hostnames/dns';
import {
  applySslProbe,
  daysUntilExpiry,
  pendingSslPatch,
  prepareSslCreateMetadata,
  probeSslHostname,
  sslHandshakeNotice,
} from '@/lib/catalog/sslProbe';

describe('ssl handshake probe', () => {
  it('keeps a new record pending until a handshake succeeds', () => {
    const created = prepareSslCreateMetadata({
      hostname: 'app.example.com',
      issuer: 'typed-note',
      expiry: '2099-01-01',
      note: 'office',
    });
    expect(created.certStatus).toBe('pending');
    expect(created.issuer).toBe('');
    expect(created.expiry).toBe('');
    expect(created.note).toBe('office');
    expect(String(created.certDetail)).toMatch(/pending until a TLS handshake succeeds/);
  });

  it('does not treat an unresolved hostname as a live certificate', async () => {
    const probe = await probeSslHostname('ssl-desk-unresolved.invalid');
    expect(probe.handshakeOk).toBe('false');
    expect(probe.certIssuer).toBe('');
    expect(probe.certNotAfter).toBe('');
    expect(probe.certStatus).toBe('failed');
    expect(sslHandshakeNotice(probe)).toMatch(/pending or failed until a handshake succeeds/);
  });

  it('records issuer and expiry from a live handshake to example.com', async () => {
    const lookup = await lookupHostnameDns('example.com');
    const address = lookup.a[0] || lookup.aaaa[0];
    expect(address).toBeTruthy();
    const tls = await handshakeHostname('example.com', address!);
    expect(tls.ok).toBe(true);
    expect(tls.issuer.length).toBeGreaterThan(0);
    expect(tls.notAfter).toBeTruthy();

    const probe = await probeSslHostname('example.com');
    expect(probe.handshakeOk).toBe('true');
    expect(probe.certStatus).toBe('present');
    expect(probe.certIssuer).toBe(tls.issuer);
    expect(probe.certNotAfter).toBe(tls.notAfter);
    expect(daysUntilExpiry(probe.certNotAfter)).toBeGreaterThan(0);

    const metadata: Record<string, unknown> = { ...pendingSslPatch('example.com') };
    applySslProbe(metadata, probe);
    expect(metadata.certIssuer).toBe(probe.certIssuer);
    expect(metadata.expiry).toBe(probe.certNotAfter);
  }, 15000);

  it('does not mark a hostname mismatch as present', async () => {
    const lookup = await lookupHostnameDns('example.com');
    const address = lookup.a[0] || lookup.aaaa[0];
    expect(address).toBeTruthy();
    const tls = await handshakeHostname('ssl-mismatch.example', address!);
    expect(tls.ok).toBe(false);
    expect(['mismatch', 'failed']).toContain(tls.certStatus);
  }, 15000);
});
