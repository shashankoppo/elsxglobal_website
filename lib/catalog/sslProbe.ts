import { sanitizeHostname } from '@/lib/catalog/names';
import { daysUntilExpiry, sslHandshakeNotice } from '@/lib/catalog/sslView';
import { lookupHostnameDns } from '@/lib/hostnames/dns';
import { isPublicAddress } from '@/lib/hostnames/names';
import { handshakeHostname, type TlsProbe } from '@/lib/hostnames/tls';

export { daysUntilExpiry, sslHandshakeNotice };

export type SslCertStatus = 'pending' | 'present' | 'failed' | 'mismatch' | 'expired';

export type SslProbeResult = {
  hostname: string;
  dnsStatus: string;
  dnsDetail: string;
  dnsCnames: string;
  dnsAddresses: string;
  certStatus: SslCertStatus;
  certDetail: string;
  certSubject: string;
  certIssuer: string;
  certNotAfter: string;
  certFingerprint: string;
  handshakeOk: 'true' | 'false';
  lastCheckedAt: string;
};

export function pendingSslPatch(hostname: string): Record<string, string> {
  const host = sanitizeHostname(hostname) || '';
  return {
    hostname: host,
    dnsStatus: '',
    dnsDetail: '',
    dnsCnames: '',
    dnsAddresses: '',
    certStatus: 'pending',
    certDetail: host
      ? 'Certificate stays pending until a TLS handshake succeeds.'
      : 'Attach a hostname, then probe the certificate.',
    certSubject: '',
    certIssuer: '',
    certNotAfter: '',
    certFingerprint: '',
    handshakeOk: '',
    lastCheckedAt: '',
    issuer: '',
    expiry: '',
  };
}

export function prepareSslCreateMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const host = sanitizeHostname(input.hostname) || '';
  const note = String(input.note || '').trim().slice(0, 240);
  const metadata: Record<string, unknown> = { ...pendingSslPatch(host) };
  if (note) metadata.note = note;
  return metadata;
}

function fromTls(tls: TlsProbe): Pick<
  SslProbeResult,
  'certStatus' | 'certDetail' | 'certSubject' | 'certIssuer' | 'certNotAfter' | 'certFingerprint' | 'handshakeOk'
> {
  return {
    certStatus: tls.certStatus,
    certDetail: tls.certDetail,
    certSubject: tls.subject,
    certIssuer: tls.issuer,
    certNotAfter: tls.notAfter || '',
    certFingerprint: tls.fingerprint,
    handshakeOk: tls.ok ? 'true' : 'false',
  };
}

export function applySslProbe(metadata: Record<string, unknown>, probe: SslProbeResult): void {
  metadata.hostname = probe.hostname;
  metadata.dnsStatus = probe.dnsStatus;
  metadata.dnsDetail = probe.dnsDetail;
  metadata.dnsCnames = probe.dnsCnames;
  metadata.dnsAddresses = probe.dnsAddresses;
  metadata.certStatus = probe.certStatus;
  metadata.certDetail = probe.certDetail;
  metadata.certSubject = probe.certSubject;
  metadata.certIssuer = probe.certIssuer;
  metadata.certNotAfter = probe.certNotAfter;
  metadata.certFingerprint = probe.certFingerprint;
  metadata.handshakeOk = probe.handshakeOk;
  metadata.lastCheckedAt = probe.lastCheckedAt;
  metadata.issuer = probe.certIssuer;
  metadata.expiry = probe.certNotAfter;
}

export async function probeSslHostname(rawHostname: unknown): Promise<SslProbeResult> {
  const hostname = sanitizeHostname(rawHostname);
  const checkedAt = new Date().toISOString();
  if (!hostname) {
    return {
      hostname: '',
      dnsStatus: 'unresolved',
      dnsDetail: 'A public hostname is required before a TLS handshake can run.',
      dnsCnames: '',
      dnsAddresses: '',
      certStatus: 'pending',
      certDetail: 'Attach a hostname, then probe the certificate.',
      certSubject: '',
      certIssuer: '',
      certNotAfter: '',
      certFingerprint: '',
      handshakeOk: 'false',
      lastCheckedAt: checkedAt,
    };
  }

  let lookup = { cnames: [] as string[], a: [] as string[], aaaa: [] as string[] };
  try {
    lookup = await lookupHostnameDns(hostname);
  } catch {
    lookup = { cnames: [], a: [], aaaa: [] };
  }

  const publicAddresses = [...lookup.a, ...lookup.aaaa].filter(isPublicAddress);
  const dnsCnames = lookup.cnames.join(', ');
  const dnsAddresses = publicAddresses.join(', ');
  const hasRecords = lookup.cnames.length > 0 || lookup.a.length > 0 || lookup.aaaa.length > 0;

  if (!hasRecords) {
    return {
      hostname,
      dnsStatus: 'unresolved',
      dnsDetail: 'No CNAME, A, or AAAA records answered for this hostname.',
      dnsCnames,
      dnsAddresses,
      certStatus: 'failed',
      certDetail: 'Hostname did not resolve, so the TLS handshake was not attempted.',
      certSubject: '',
      certIssuer: '',
      certNotAfter: '',
      certFingerprint: '',
      handshakeOk: 'false',
      lastCheckedAt: checkedAt,
    };
  }

  if (!publicAddresses.length) {
    return {
      hostname,
      dnsStatus: 'private',
      dnsDetail: 'Hostname resolved only to private addresses, so the TLS handshake was not attempted.',
      dnsCnames,
      dnsAddresses: '',
      certStatus: 'failed',
      certDetail: 'Certificate stays pending because a public address was not available for the handshake.',
      certSubject: '',
      certIssuer: '',
      certNotAfter: '',
      certFingerprint: '',
      handshakeOk: 'false',
      lastCheckedAt: checkedAt,
    };
  }

  const tls = await handshakeHostname(hostname, publicAddresses[0]);
  return {
    hostname,
    dnsStatus: lookup.cnames.length ? 'cname' : 'address',
    dnsDetail: lookup.cnames.length
      ? `CNAME ${lookup.cnames.join(', ')}.`
      : `Resolved to ${publicAddresses.join(', ')}.`,
    dnsCnames,
    dnsAddresses,
    ...fromTls(tls),
    lastCheckedAt: checkedAt,
  };
}

