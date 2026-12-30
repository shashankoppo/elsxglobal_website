import { judgeDns, lookupHostnameDns, lookupPlatformAddresses, type DnsLookup } from './dns';
import { platformHostname } from './names';
import { handshakeHostname, type TlsProbe } from './tls';

export type HostnameProbe = {
  status: 'pending' | 'dns_ready' | 'active' | 'failed';
  dnsStatus: string;
  dnsDetail: string;
  cnameRecords: string[];
  addresses: string[];
  certStatus: 'pending' | 'present' | 'failed' | 'mismatch' | 'expired';
  certDetail: string;
  certSubject: string;
  certIssuer: string;
  certNotAfter: string | null;
  certFingerprint: string;
  checkedAt: string;
  platformHost: string;
};

function pendingCert(detail: string): Pick<
  HostnameProbe,
  'certStatus' | 'certDetail' | 'certSubject' | 'certIssuer' | 'certNotAfter' | 'certFingerprint'
> {
  return {
    certStatus: 'pending',
    certDetail: detail,
    certSubject: '',
    certIssuer: '',
    certNotAfter: null,
    certFingerprint: '',
  };
}

function fromTls(tls: TlsProbe): Pick<
  HostnameProbe,
  'certStatus' | 'certDetail' | 'certSubject' | 'certIssuer' | 'certNotAfter' | 'certFingerprint'
> {
  return {
    certStatus: tls.certStatus,
    certDetail: tls.certDetail,
    certSubject: tls.subject,
    certIssuer: tls.issuer,
    certNotAfter: tls.notAfter,
    certFingerprint: tls.fingerprint,
  };
}

export async function probeCustomHostname(hostname: string): Promise<HostnameProbe> {
  const platformHost = platformHostname();
  const checkedAt = new Date().toISOString();
  let lookup: DnsLookup = { cnames: [], a: [], aaaa: [] };
  try {
    lookup = await lookupHostnameDns(hostname);
  } catch {
    lookup = { cnames: [], a: [], aaaa: [] };
  }
  const platformAddresses = await lookupPlatformAddresses().catch(() => [] as string[]);
  const dns = judgeDns(lookup, platformHost, platformAddresses);

  if (!dns.pointsHere) {
    return {
      status: dns.dnsStatus === 'unresolved' ? 'pending' : 'failed',
      dnsStatus: dns.dnsStatus,
      dnsDetail: dns.dnsDetail,
      cnameRecords: lookup.cnames,
      addresses: [...lookup.a, ...lookup.aaaa],
      ...pendingCert(
        dns.dnsStatus === 'unresolved'
          ? 'Certificate stays pending until DNS points at this deployment and a TLS handshake succeeds.'
          : 'Certificate was not recorded because DNS does not point at this deployment.',
      ),
      checkedAt,
      platformHost,
    };
  }

  if (!dns.publicAddresses.length) {
    return {
      status: 'failed',
      dnsStatus: dns.dnsStatus,
      dnsDetail: 'Hostname resolved only to private addresses, so the TLS handshake was not attempted.',
      cnameRecords: lookup.cnames,
      addresses: [...lookup.a, ...lookup.aaaa],
      ...pendingCert('Certificate stays pending because a public address was not available for the handshake.'),
      checkedAt,
      platformHost,
    };
  }

  const tls = await handshakeHostname(hostname, dns.publicAddresses[0]);
  if (!tls.ok) {
    return {
      status: 'failed',
      dnsStatus: dns.dnsStatus,
      dnsDetail: dns.dnsDetail,
      cnameRecords: lookup.cnames,
      addresses: [...lookup.a, ...lookup.aaaa],
      ...fromTls(tls),
      checkedAt,
      platformHost,
    };
  }

  return {
    status: 'active',
    dnsStatus: dns.dnsStatus,
    dnsDetail: dns.dnsDetail,
    cnameRecords: lookup.cnames,
    addresses: [...lookup.a, ...lookup.aaaa],
    ...fromTls(tls),
    checkedAt,
    platformHost,
  };
}
