/**
 * Public registry RDAP read via the IANA bootstrap file.
 * VaultHost is not the registrar of record and this helper does not return registrant contacts.
 */

type BootstrapCache = { at: number; services: Array<[string[], string[]]> };

let cache: BootstrapCache | null = null;

async function rdapBaseForTld(tld: string): Promise<string | null> {
  const now = Date.now();
  if (!cache || now - cache.at > 6 * 60 * 60 * 1000) {
    const res = await fetch('https://data.iana.org/rdap/dns.json', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const body = (await res.json()) as { services?: Array<[string[], string[]]> };
    cache = { at: now, services: Array.isArray(body.services) ? body.services : [] };
  }
  const hit = cache.services.find((row) => Array.isArray(row[0]) && row[0].includes(tld));
  const base = hit?.[1]?.find((url) => url.startsWith('https://')) || hit?.[1]?.[0] || '';
  return base ? base.replace(/\/?$/, '/') : null;
}

export async function fetchRegistryRdap(domain: string, signal?: AbortSignal): Promise<
  | { ok: true; status: number; body: Record<string, unknown> }
  | { ok: false; status: number }
> {
  const tld = domain.split('.').pop() || '';
  const base = await rdapBaseForTld(tld);
  if (!base) return { ok: false, status: 503 };
  const res = await fetch(`${base}domain/${encodeURIComponent(domain)}`, {
    headers: { Accept: 'application/rdap+json, application/json' },
    redirect: 'follow',
    signal,
  });
  if (res.status === 404) return { ok: false, status: 404 };
  if (!res.ok) return { ok: false, status: 503 };
  const body = await res.json().catch(() => null);
  if (!body || typeof body !== 'object') return { ok: false, status: 503 };
  return { ok: true, status: 200, body: body as Record<string, unknown> };
}
