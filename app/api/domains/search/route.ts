import { NextResponse } from 'next/server';
import { consumeRateLimit, clientIpFromHeaders } from '@/lib/http/rateLimit';
import { expandDomainSearch, tldForDomain } from '@/lib/domains/catalog';
import { loadPriceBook } from '@/lib/domains/pricingStore';
import { fetchRegistryRdap, warmRdapBootstrap } from '@/lib/domains/rdapLookup';
import { checkRegistrarAvailability, loadRegistrarSettings, registrarReadiness } from '@/lib/domains/registrarDesk';

export const dynamic = 'force-dynamic';

type SearchStatus = 'available' | 'taken' | 'premium' | 'invalid' | 'unregistered' | 'registered' | 'unknown';

const SETTINGS_TTL_MS = 30_000;
const RESULT_TTL_MS = 60_000;
let settingsCache: { at: number; value: Promise<Record<string, unknown>> } | null = null;
const registryCache = new Map<string, { at: number; status: SearchStatus }>();

function cachedSettings() {
  if (!settingsCache || Date.now() - settingsCache.at > SETTINGS_TTL_MS) {
    settingsCache = { at: Date.now(), value: loadRegistrarSettings() };
  }
  return settingsCache.value;
}

const inflight = new Map<string, Promise<SearchStatus>>();

function registryStatus(domain: string): Promise<SearchStatus> {
  const hit = registryCache.get(domain);
  if (hit && Date.now() - hit.at < RESULT_TTL_MS) return Promise.resolve(hit.status);
  let pending = inflight.get(domain);
  if (!pending) {
    pending = probeRegistry(domain).finally(() => inflight.delete(domain));
    inflight.set(domain, pending);
  }
  return pending;
}

async function probeRegistry(domain: string): Promise<SearchStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetchRegistryRdap(domain, controller.signal);
    const status: SearchStatus = res.status === 404 ? 'unregistered' : res.ok ? 'registered' : 'unknown';
    if (status !== 'unknown') {
      if (registryCache.size > 2000) registryCache.clear();
      registryCache.set(domain, { at: Date.now(), status });
    }
    return status;
  } catch {
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: Request) {
  const limited = consumeRateLimit(`domain-search:${clientIpFromHeaders(req.headers)}`, {
    limit: 12,
    windowMs: 60_000,
  });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many searches. Try again in a minute.' }, { status: 429 });
  }

  const url = new URL(req.url);
  const { book } = await loadPriceBook();
  const catalog = book.rates.filter((row) => row.enabled && row.registerEnabled !== false);
  const domains = expandDomainSearch((url.searchParams.get('q') || '').slice(0, 2000), catalog, url.searchParams.get('tld') || undefined);
  if (domains.length === 0) {
    return NextResponse.json({ error: 'Use letters, numbers, and hyphens for your domain name.' }, { status: 400 });
  }

  const settings = await cachedSettings();
  const statuses = new Map<string, SearchStatus>();
  let source: 'registrar' | 'registry' = 'registry';

  const ready = registrarReadiness(settings);
  const bootstrap = ready.live ? Promise.resolve() : warmRdapBootstrap();
  if (ready.live) {
    source = 'registrar';
    const checked = await checkRegistrarAvailability(settings, domains);
    const byDomain = new Map((checked.data || []).map((row) => [row.domain, row]));
    for (const domain of domains) {
      const row = byDomain.get(domain);
      if (!row) {
        statuses.set(domain, 'unknown');
        continue;
      }
      statuses.set(domain, row.invalid ? 'invalid' : row.premium ? 'premium' : row.available ? 'available' : 'taken');
    }
  }

  if (source === 'registry') {
    await bootstrap;
    const results = await Promise.all(domains.map(registryStatus));
    domains.forEach((domain, index) => statuses.set(domain, results[index]));
  }

  const registrarLive = registrarReadiness(settings).live;
  return NextResponse.json({
    source,
    registrarLive,
    results: domains.map((domain) => {
      const tld = catalog.find((row) => row.planId === tldForDomain(domain, catalog)?.planId)!;
      return {
        domain,
        tld: tld.tld,
        planId: tld.planId,
        pricePaise: tld.pricePaise,
        renewPaise: tld.renewPaise,
        status: statuses.get(domain) || 'unknown',
      };
    }),
  });
}
