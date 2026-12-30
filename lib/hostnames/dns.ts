import { Resolver } from 'dns/promises';
import { isPublicAddress, normalizeDnsName, platformHostname } from './names';

export type DnsLookup = {
  cnames: string[];
  a: string[];
  aaaa: string[];
};

export type DnsVerdict = {
  dnsStatus: 'unresolved' | 'cname_ok' | 'a_ok' | 'mismatch';
  dnsDetail: string;
  pointsHere: boolean;
  publicAddresses: string[];
};

function resolver(): Resolver {
  return new Resolver({ timeout: 3000, tries: 1 });
}

export async function lookupHostnameDns(hostname: string): Promise<DnsLookup> {
  const dns = resolver();
  const [cnames, a, aaaa] = await Promise.all([
    dns.resolveCname(hostname).catch(() => [] as string[]),
    dns.resolve4(hostname).catch(() => [] as string[]),
    dns.resolve6(hostname).catch(() => [] as string[]),
  ]);
  return {
    cnames: cnames.map(normalizeDnsName).filter(Boolean),
    a,
    aaaa,
  };
}

export async function lookupPlatformAddresses(): Promise<string[]> {
  const host = platformHostname();
  const lookup = await lookupHostnameDns(host);
  return [...lookup.a, ...lookup.aaaa];
}

export function judgeDns(lookup: DnsLookup, platformHost: string, platformAddresses: string[]): DnsVerdict {
  const publicAddresses = [...lookup.a, ...lookup.aaaa].filter(isPublicAddress);
  const cnameHit = lookup.cnames.some((name) => name === platformHost);
  const addressHit = publicAddresses.some((ip) => platformAddresses.includes(ip));
  const hasRecords = lookup.cnames.length > 0 || lookup.a.length > 0 || lookup.aaaa.length > 0;

  if (!hasRecords) {
    return {
      dnsStatus: 'unresolved',
      dnsDetail: 'No CNAME, A, or AAAA records answered for this hostname.',
      pointsHere: false,
      publicAddresses,
    };
  }
  if (cnameHit) {
    return {
      dnsStatus: 'cname_ok',
      dnsDetail: `CNAME points to ${platformHost}.`,
      pointsHere: true,
      publicAddresses,
    };
  }
  if (addressHit) {
    return {
      dnsStatus: 'a_ok',
      dnsDetail: `Address records match ${platformHost}.`,
      pointsHere: true,
      publicAddresses,
    };
  }
  const seen = [
    lookup.cnames.length ? `CNAME ${lookup.cnames.join(', ')}` : '',
    publicAddresses.length ? `addresses ${publicAddresses.join(', ')}` : lookup.a.length || lookup.aaaa.length ? 'only private addresses' : '',
  ]
    .filter(Boolean)
    .join('; ');
  return {
    dnsStatus: 'mismatch',
    dnsDetail: `DNS does not point at ${platformHost}${seen ? ` (${seen})` : ''}.`,
    pointsHere: false,
    publicAddresses,
  };
}
