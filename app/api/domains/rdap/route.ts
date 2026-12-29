import { NextResponse } from 'next/server';
import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { isRegistrableDomain, normalizeDomainName } from '@/lib/domains/namesilo';
import { fetchRegistryRdap } from '@/lib/domains/rdapLookup';

export const dynamic = 'force-dynamic';

function eventDate(events: unknown, action: string): string | null {
  if (!Array.isArray(events)) return null;
  const match = events.find((item) => item && typeof item === 'object' && String((item as { eventAction?: string }).eventAction || '') === action);
  const date = match && typeof match === 'object' ? String((match as { eventDate?: string }).eventDate || '') : '';
  return date || null;
}

export async function GET(req: Request) {
  const limited = consumeRateLimit(`rdap:${clientIpFromHeaders(req.headers)}`, { limit: 15, windowMs: 60_000 });
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many registration lookups. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } },
    );
  }

  const domain = normalizeDomainName(new URL(req.url).searchParams.get('domain') || '');
  if (!isRegistrableDomain(domain)) {
    return NextResponse.json({ error: 'Enter a valid domain name.' }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetchRegistryRdap(domain, controller.signal);
    if (res.status === 404) {
      return NextResponse.json({ found: false, domain, message: 'The registry RDAP service has no record for this name.' });
    }
    if (!res.ok) {
      return NextResponse.json({ error: 'Registry RDAP did not answer.' }, { status: 503 });
    }
    const record = res.body;
    const nameservers = Array.isArray(record.nameservers)
      ? record.nameservers
          .map((item) => (item && typeof item === 'object' ? String((item as { ldhName?: string }).ldhName || '') : ''))
          .filter(Boolean)
      : [];
    const registrar = Array.isArray(record.entities)
      ? record.entities
          .map((entity) => {
            if (!entity || typeof entity !== 'object') return '';
            const roles = (entity as { roles?: unknown }).roles;
            if (!Array.isArray(roles) || !roles.includes('registrar')) return '';
            const vcard = (entity as { vcardArray?: unknown }).vcardArray;
            if (Array.isArray(vcard) && Array.isArray(vcard[1])) {
              const fn = (vcard[1] as unknown[]).find((row) => Array.isArray(row) && row[0] === 'fn');
              if (Array.isArray(fn)) return String(fn[3] || '');
            }
            return String((entity as { handle?: string }).handle || '');
          })
          .find(Boolean) || null
      : null;

    return NextResponse.json({
      found: true,
      domain,
      source: 'registry-rdap',
      note: 'This is a public registry RDAP read. VaultHost is not the registrar of record and does not publish registrant contact data.',
      status: Array.isArray(record.status) ? record.status.map(String) : [],
      registrar,
      registered: eventDate(record.events, 'registration'),
      expires: eventDate(record.events, 'expiration'),
      updated: eventDate(record.events, 'last changed'),
      dnssec:
        record.secureDNS && typeof record.secureDNS === 'object'
          ? Boolean((record.secureDNS as { delegationSigned?: unknown }).delegationSigned)
          : null,
      nameservers,
    });
  } catch {
    return NextResponse.json({ error: 'Registry RDAP did not answer.' }, { status: 503 });
  } finally {
    clearTimeout(timer);
  }
}
