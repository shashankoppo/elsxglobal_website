/**
 * Public registry RDAP read via the IANA bootstrap file.
 * VaultHost is not the registrar of record and this helper does not return registrant contacts.
 */

type BootstrapCache = { at: number; services: Array<[string[], string[]]> };

let cache: BootstrapCache | null = null;
let loading: Promise<BootstrapCache | null> | null = null;

// Registry RDAP servers that are not listed in the IANA bootstrap file.
const FALLBACK_RDAP = new Map([
  ['io', 'https://rdap.identitydigital.services/rdap/'],
  ['co', 'https://rdap.registry.co/co/'],
]);

function loadBootstrap(): Promise<BootstrapCache | null> {
  loading ??= (async () => {
    const res = await fetch('https://data.iana.org/rdap/dns.json', { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const body = (await res.json()) as { services?: Array<[string[], string[]]> };
    cache = { at: Date.now(), services: Array.isArray(body.services) ? body.services : [] };
    return cache;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

export async function warmRdapBootstrap(): Promise<void> {
  if (!cache || Date.now() - cache.at > 6 * 60 * 60 * 1000) await loadBootstrap().catch(() => null);
}

async function rdapBaseForTld(tld: string): Promise<string | null> {
  const current = cache && Date.now() - cache.at <= 6 * 60 * 60 * 1000 ? cache : await loadBootstrap();
  if (!current) return FALLBACK_RDAP.get(tld) || null;
  const hit = current.services.find((row) => Array.isArray(row[0]) && row[0].includes(tld));
  const base = hit?.[1]?.find((url) => url.startsWith('https://')) || hit?.[1]?.[0] || FALLBACK_RDAP.get(tld) || '';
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
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    return { ok: false, status: res.status === 404 ? 404 : 503 };
  }
  const body = await res.json().catch(() => null);
  if (!body || typeof body !== 'object') return { ok: false, status: 503 };
  return { ok: true, status: 200, body: body as Record<string, unknown> };
}
