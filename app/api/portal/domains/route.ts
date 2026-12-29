import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/supabase/auth-helpers';
import { consumeRateLimit } from '@/lib/http/rateLimit';
import {
  runDomainControl,
  runRegistrarDns,
  requestDomainTransfer,
  listCustomerTransferRequests,
  listCustomerDomainActivity,
  cancelDomainTransfer,
  type DomainControlAction,
} from '@/lib/domains/domainControl';
import { cleanDomainInput, tldForDomain } from '@/lib/domains/catalog';
import { analyzePortfolio, isHostname, remainingYears } from '@/lib/domains/portfolio';
import { termRange } from '@/lib/domains/pricing';
import {
  addWatch, listAutoRenew, listLabels, listWatchlist, loadPreferences, loadPriceBook,
  removeWatch, saveLabel, savePreferences, serverQuote, setDomainAutoRenew,
} from '@/lib/domains/pricingStore';
import { nameSiloFromSettings } from '@/lib/domains/namesilo';
import { fetchRegistryRdap } from '@/lib/domains/rdapLookup';
import { CUSTOMER_SERVICE_LIST_SELECT, CUSTOMER_SERVICE_LIST_SELECT_FALLBACK } from '@/lib/portal/customerServiceSelect';
import { isDomainService, loadRegistrarSettings, registrarReadiness, registrarSummary } from '@/lib/domains/registrarDesk';
import { domainLifecycle, domainLifecycleLabel } from '@/lib/domains/lifecycle';
import { listAccessibleOwnerIds } from '@/lib/portal/serviceAccess';

export const dynamic = 'force-dynamic';

const ACTIONS = new Set<DomainControlAction>(['sync', 'lock', 'unlock', 'nameservers', 'email-auth-code', 'privacy-on', 'privacy-off']);
const DNS_ACTIONS = new Set(['dns-list', 'dns-add', 'dns-update', 'dns-delete']);

type ServiceRow = Record<string, unknown>;

function mergeById(rows: ServiceRow[]): ServiceRow[] {
  const map = new Map<string, ServiceRow>();
  for (const row of rows) {
    const id = String(row.id || '');
    if (id && !map.has(id)) map.set(id, row);
  }
  return Array.from(map.values());
}

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const [transfers, activity] = await Promise.all([
    listCustomerTransferRequests(auth.userId),
    listCustomerDomainActivity(auth.userId),
  ]);
  const ownerIds = await listAccessibleOwnerIds(auth.supabase, auth.userId);
  const seatOwnerIds = ownerIds.filter((id) => id !== auth.userId);
  const { data: memberships } = await auth.supabase
    .from('organization_members')
    .select('org_id')
    .eq('user_id', auth.userId)
    .eq('status', 'active');
  const orgIds = Array.from(new Set((memberships || []).map((row: { org_id?: string }) => row.org_id).filter(Boolean))) as string[];

  const selectDomains = async (select: string) => {
    const [own, seats, orgs] = await Promise.all([
      auth.supabase.from('hosting_services').select(select).eq('user_id', auth.userId).order('created_at', { ascending: false }).limit(100),
      seatOwnerIds.length
        ? auth.supabase.from('hosting_services').select(select).in('user_id', seatOwnerIds).order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [] as ServiceRow[], error: null }),
      orgIds.length
        ? auth.supabase.from('hosting_services').select(select).in('org_id', orgIds).order('created_at', { ascending: false }).limit(100)
        : Promise.resolve({ data: [] as ServiceRow[], error: null }),
    ]);
    return { own, seats, orgs };
  };
  const primaryDomains = await selectDomains(CUSTOMER_SERVICE_LIST_SELECT);
  const { own, seats, orgs } = primaryDomains.own.error
    ? await selectDomains(CUSTOMER_SERVICE_LIST_SELECT_FALLBACK)
    : primaryDomains;
  if (own.error) {
    return NextResponse.json({ error: 'Your domains could not be loaded. Try again shortly.' }, { status: 503 });
  }

  const services = mergeById([
    ...((own.data || []) as unknown as ServiceRow[]),
    ...((seats.data || []) as unknown as ServiceRow[]),
    ...((orgs.data || []) as unknown as ServiceRow[]),
  ])
    .filter((row) => isDomainService(row))
    .map((row) => {
      const registrar = registrarSummary(row);
      const lifecycle = domainLifecycle({ registrarStatus: registrar?.status, expires: registrar?.expires });
      const domain = String(row.domain || row.hostname || '').toLowerCase();
      return {
        id: row.id,
        domain: row.domain || row.hostname || null,
        plan_id: row.plan_id || tldForDomain(domain)?.planId || null,
        manageable: row.user_id === auth.userId,
        plan_name: row.plan_name || null,
        status: row.status || null,
        setup_status: row.setup_status || null,
        created_at: row.created_at || null,
        issued_at: row.issued_at || row.created_at || null,
        renewal_date: row.renewal_date || row.next_renewal_at || null,
        registrar: registrar
          ? {
              status: registrar.status,
              expires: registrar.expires || null,
              locked: registrar.locked ?? null,
              privacy: registrar.privacy ?? null,
              checked_at: registrar.checked_at,
              nameservers: registrar.nameservers || [],
              message: registrar.message || null,
              provider: registrar.provider,
            }
          : null,
        lifecycle,
        lifecycleLabel: domainLifecycleLabel(lifecycle),
      };
    });

  const [ctx, preferences, watchlist, labels, renewals] = await Promise.all([
    loadPriceBook(auth.userId),
    loadPreferences(auth.userId),
    listWatchlist(auth.userId),
    listLabels(auth.userId),
    listAutoRenew(auth.userId),
  ]);
  const enriched = services.map((row) => {
    const id = String(row.id);
    const planId = String(row.plan_id || '');
    const rate = ctx.book.rates.find((item) => item.planId === planId);
    const expires = (row.registrar?.expires || row.renewal_date || null) as string | null;
    const range = rate ? termRange(rate, 'renew', remainingYears(expires)) : { min: 0, max: 0 };
    const options: Array<{ years: number; paise: number }> = [];
    for (let y = range.min; y >= 1 && y <= range.max; y += 1) {
      const quote = serverQuote(ctx, planId, 'renew', y, expires);
      if (quote) options.push({ years: y, paise: quote.totalPaise });
    }
    return {
      ...row,
      renewal_options: options,
      renewal_paise: options[0]?.paise || rate?.renewPaise || 0,
      privacy_supported: rate?.privacySupported ?? true,
      auto_renew: renewals.has(id) ? renewals.get(id)! : null,
      tags: labels.get(id)?.tags || [],
      note: labels.get(id)?.note || '',
    };
  });
  const portfolio = analyzePortfolio(
    enriched.filter((row) => row.manageable).map((row) => ({
      id: String(row.id),
      domain: row.domain ? String(row.domain) : null,
      lifecycle: row.lifecycle,
      expires: (row.registrar?.expires || row.renewal_date || null) as string | null,
      locked: row.registrar?.locked ?? null,
      privacy: row.registrar?.privacy ?? null,
      privacySupported: row.privacy_supported,
      nameservers: row.registrar?.nameservers || [],
      checkedAt: row.registrar?.checked_at || null,
      autoRenew: row.auto_renew,
      renewalPaise: row.renewal_paise,
    })),
    preferences,
  );

  return NextResponse.json({
    transfers,
    services: enriched,
    activity,
    portfolio,
    preferences,
    watchlist,
    account: { ...ctx.book.account, transferOutBlocked: Boolean(ctx.account?.transferOutBlocked) },
  });
}

async function watchStatuses(domains: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!domains.length) return out;
  const settings = await loadRegistrarSettings();
  if (registrarReadiness(settings).live) {
    const checked = await nameSiloFromSettings(settings).checkAvailability(domains);
    if (checked.ok && checked.data) {
      for (const row of checked.data) out.set(row.domain, row.invalid ? 'invalid' : row.premium ? 'premium' : row.available ? 'available' : 'taken');
      return out;
    }
  }
  await Promise.all(domains.map(async (domain) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetchRegistryRdap(domain, controller.signal);
      out.set(domain, res.status === 404 ? 'unregistered' : res.ok ? 'registered' : 'unknown');
    } catch {
      out.set(domain, 'unknown');
    } finally {
      clearTimeout(timer);
    }
  }));
  return out;
}

const BULK_ACTIONS = new Set<DomainControlAction>(['sync', 'lock', 'unlock', 'privacy-on', 'privacy-off', 'nameservers']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function runAccountAction(userId: string, action: string, body: Record<string, unknown>): Promise<NextResponse | null> {
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  const done = (message: string, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: true, message, ...extra });
  const serviceId = String(body.serviceId || '');

  switch (action) {
    case 'save-preferences': {
      const raw = (body.preferences && typeof body.preferences === 'object' ? body.preferences : {}) as Record<string, unknown>;
      const hosts = Array.isArray(raw.nameservers) ? raw.nameservers.map((h) => String(h || '').trim().toLowerCase()).filter(Boolean) : [];
      if (hosts.length && (hosts.length < 2 || hosts.some((h) => !isHostname(h)))) return fail('Enter at least two valid nameservers, or leave them empty.');
      const preferences = await savePreferences(userId, { ...raw, nameservers: hosts });
      return done('Domain defaults saved.', { preferences });
    }
    case 'watch-add': {
      const domain = cleanDomainInput(String(body.domain || ''));
      if (!tldForDomain(domain) || !isHostname(domain)) return fail('Enter a full domain with a supported extension.');
      const status = (await watchStatuses([domain])).get(domain) || 'unknown';
      if (!(await addWatch(userId, domain, status))) return fail('Your watchlist holds up to 50 domains.', 409);
      return done(`${domain} added to your watchlist.`);
    }
    case 'watch-remove':
      await removeWatch(userId, cleanDomainInput(String(body.domain || '')));
      return done('Removed from your watchlist.');
    case 'watch-refresh': {
      const limited = consumeRateLimit(`domain-watch:${userId}`, { limit: 3, windowMs: 60_000 });
      if (!limited.ok) return fail('Wait a minute before refreshing again.', 429);
      const rows = await listWatchlist(userId);
      const domains = rows.map((row) => String(row.domain));
      const statuses = await watchStatuses(domains);
      for (const domain of domains) await addWatch(userId, domain, statuses.get(domain) || 'unknown');
      return done('Watchlist refreshed.');
    }
    case 'save-label':
      if (!UUID.test(serviceId) || !(await saveLabel(userId, serviceId, body.tags, body.note))) return fail('Service not found.', 404);
      return done('Tags and note saved.');
    case 'auto-renew': {
      const enabled = body.enabled === true;
      if (!UUID.test(serviceId) || !(await setDomainAutoRenew(userId, serviceId, enabled))) return fail('Renewal billing is not set up for this domain.', 409);
      return done(enabled ? 'Renewal billing turned on.' : 'Renewal billing turned off.');
    }
    case 'transfer-cancel': {
      const id = String(body.transferId || '');
      if (!UUID.test(id) || !(await cancelDomainTransfer(userId, id))) return fail('This transfer can no longer be cancelled.', 409);
      return done('Transfer request cancelled.');
    }
    case 'bulk': {
      const op = String(body.operation || '');
      const ids = Array.isArray(body.serviceIds) ? Array.from(new Set(body.serviceIds.map(String))).filter((id) => UUID.test(id)) : [];
      if (!ids.length || ids.length > 20) return fail('Select between 1 and 20 domains.');
      const limited = consumeRateLimit(`domain-bulk:${userId}`, { limit: 5, windowMs: 60_000 });
      if (!limited.ok) return fail('Too many bulk actions. Try again shortly.', 429);
      const results: Array<{ serviceId: string; ok: boolean; message: string }> = [];
      for (const id of ids) {
        if (op === 'auto-renew-on' || op === 'auto-renew-off') {
          const ok = await setDomainAutoRenew(userId, id, op === 'auto-renew-on');
          results.push({ serviceId: id, ok, message: ok ? 'Updated.' : 'Renewal billing is not set up.' });
        } else if (BULK_ACTIONS.has(op as DomainControlAction)) {
          const nameservers = Array.isArray(body.nameservers) ? body.nameservers.map(String) : [];
          const result = await runDomainControl({ serviceId: id, action: op as DomainControlAction, nameservers, actor: 'customer', userId });
          results.push({ serviceId: id, ok: result.ok, message: result.message });
        } else {
          return fail('Unknown bulk action.');
        }
      }
      const okCount = results.filter((row) => row.ok).length;
      return done(`${okCount} of ${results.length} domains updated.`, { results });
    }
    default:
      return null;
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const limited = consumeRateLimit(`portal-domain:${auth.userId}`, { limit: 30, windowMs: 60_000 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many domain actions. Try again shortly.' }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');

  if (action === 'transfer-request') {
    const result = await requestDomainTransfer({
      userId: auth.userId,
      domain: String(body.domain || ''),
      authCode: String(body.authCode || ''),
    });
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
    return NextResponse.json(result);
  }

  try {
    const handled = await runAccountAction(auth.userId, action, body);
    if (handled) return handled;
  } catch {
    return NextResponse.json({ error: 'That change could not be saved. Try again shortly.' }, { status: 503 });
  }

  if (!ACTIONS.has(action as DomainControlAction) && !DNS_ACTIONS.has(action)) {
    return NextResponse.json({ error: 'Unknown domain action.' }, { status: 400 });
  }

  const serviceId = String(body.serviceId || '').trim();
  if (!serviceId) return NextResponse.json({ error: 'serviceId is required.' }, { status: 400 });

  if (DNS_ACTIONS.has(action)) {
    const result = await runRegistrarDns({
      serviceId,
      userId: auth.userId,
      action: action as 'dns-list' | 'dns-add' | 'dns-update' | 'dns-delete',
      recordId: String(body.recordId || ''),
      record: body.record && typeof body.record === 'object' ? body.record : {},
    });
    if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
    return NextResponse.json({ ok: true, message: result.message, records: result.records ?? null });
  }

  const nameservers = Array.isArray(body.nameservers)
    ? body.nameservers.map((item: unknown) => String(item || '').trim()).filter(Boolean)
    : String(body.nameservers || '')
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean);

  const result = await runDomainControl({
    serviceId,
    action: action as DomainControlAction,
    nameservers,
    actor: 'customer',
    userId: auth.userId,
  });
  if (!result.ok) return NextResponse.json({ error: result.message }, { status: 409 });
  return NextResponse.json({ ok: true, message: result.message, registrar: result.registrar || null });
}
