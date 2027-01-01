/**
 * Domain registrar desk. Automatic register, renew, and sync follow
 * provisioning_settings.domains_provider (namesilo | namecheap | resellerclub).
 * VaultHost is a reseller, not an ICANN registrar. A missing key never looks
 * like a completed registration, and a selected provider is never swapped
 * for another registrar after checkout.
 */

import { getPlan } from '@/lib/platform/plan-registry';
import { pgFindOneByColumn } from '@/lib/db/pgFallback';
import {
  isRegistrableDomain,
  nameSiloFromSettings,
  normalizeDomainName,
  type NameSiloClient,
} from '@/lib/domains/namesilo';
import {
  registrarProvider,
  registrarReadiness,
  type RegistrarProvider,
  type RegistrarReadiness,
} from '@/lib/domains/registrarSelect';

export { registrarProvider, registrarReadiness };
export type { RegistrarProvider, RegistrarReadiness };

type AdminLike = {
  from: (table: string) => any;
};

export type RegistrarRecord = {
  provider: string;
  status: 'registered' | 'failed' | 'pending' | 'renew_failed' | 'staff' | 'transfer_pending';
  code?: string;
  expires?: string;
  nameservers?: string[];
  privacy?: boolean;
  locked?: boolean;
  message?: string;
  created?: string;
  forward_url?: string;
  forward_type?: string;
  verification_required?: boolean;
  checked_at?: string;
  environment?: 'sandbox' | 'live';
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

export async function loadRegistrarSettings(admin?: AdminLike | null): Promise<Record<string, unknown>> {
  if (admin) {
    try {
      const { data } = await admin.from('provisioning_settings').select('*').eq('id', 1).maybeSingle();
      if (data && typeof data === 'object') return data as Record<string, unknown>;
    } catch {
      // Fall through to direct Postgres when PostgREST is unavailable.
    }
  }
  const row = await pgFindOneByColumn('provisioning_settings', 'id', 1).catch(() => null);
  return row || {};
}

export function domainPlanTld(planId: string | null | undefined, planName?: string | null): string {
  const plan = planId ? getPlan(planId) : undefined;
  if (plan?.category === 'domains') {
    const fromName = plan.name.replace(/\s+Domain Registration$/i, '').trim().toLowerCase();
    if (fromName.startsWith('.')) return fromName;
  }
  const named = text(planName).replace(/\s+Domain Registration$/i, '').trim().toLowerCase();
  return named.startsWith('.') ? named : '';
}

export function isDomainService(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  const planId = text(row.plan_id);
  if (planId && getPlan(planId)?.category === 'domains') return true;
  if (text(row.tier).toLowerCase() === 'domain') return true;
  return /domain registration$/i.test(text(row.plan_name));
}

export function registrarSummary(row: Record<string, unknown> | null | undefined): RegistrarRecord | null {
  const specs = row?.specs_json && typeof row.specs_json === 'object' ? (row.specs_json as Record<string, unknown>) : null;
  const registrar = specs?.registrar && typeof specs.registrar === 'object' ? (specs.registrar as Record<string, unknown>) : null;
  if (!registrar) return null;
  const status = text(registrar.status);
  if (!status) return null;
  return {
    provider: text(registrar.provider) || 'namesilo',
    status: status as RegistrarRecord['status'],
    code: text(registrar.code) || undefined,
    expires: text(registrar.expires) || undefined,
    nameservers: Array.isArray(registrar.nameservers) ? registrar.nameservers.map((item) => text(item)).filter(Boolean) : undefined,
    privacy: typeof registrar.privacy === 'boolean' ? registrar.privacy : undefined,
    locked: typeof registrar.locked === 'boolean' ? registrar.locked : undefined,
    message: text(registrar.message) || undefined,
    created: text(registrar.created) || undefined,
    forward_url: text(registrar.forward_url) || undefined,
    forward_type: text(registrar.forward_type) || undefined,
    verification_required: registrar.verification_required === true || undefined,
    checked_at: text(registrar.checked_at) || '',
    environment: registrar.environment === 'sandbox' ? 'sandbox' : registrar.environment === 'live' ? 'live' : undefined,
  };
}

export async function assertDomainCheckout(input: {
  planId: string;
  domain: string;
  admin?: AdminLike | null;
}): Promise<{ ok: true; domain: string } | { ok: false; status: number; error: string }> {
  const plan = getPlan(input.planId);
  if (!plan || plan.category !== 'domains') return { ok: true, domain: normalizeDomainName(input.domain) };

  const domain = normalizeDomainName(input.domain);
  const tld = domainPlanTld(plan.id, plan.name);
  if (!domain || !isRegistrableDomain(domain)) {
    return { ok: false, status: 400, error: 'Enter the domain to register, including the extension.' };
  }
  if (tld && !domain.endsWith(tld)) {
    return { ok: false, status: 400, error: `This SKU registers ${tld} names only.` };
  }

  const settings = await loadRegistrarSettings(input.admin);
  const ready = registrarReadiness(settings);
  if (!ready.live) {
    return {
      ok: false,
      status: 503,
      error: ready.message || 'Domain registration is not live yet. Contact support to register this name.',
    };
  }

  const checked = await checkRegistrarAvailability(settings, [domain]);
  const row = checked.data?.[0];
  if (!checked.ok || !row) {
    return { ok: false, status: 503, error: 'Domain availability could not be confirmed. Try again shortly.' };
  }
  if (row.invalid) return { ok: false, status: 400, error: 'That domain name is not valid for registration.' };
  if (!row.available) return { ok: false, status: 409, error: 'That domain is not available to register.' };
  if (row.premium) {
    return { ok: false, status: 409, error: 'Premium domains are not sold at the catalog price. Contact support.' };
  }
  return { ok: true, domain };
}

export async function checkRegistrarAvailability(
  settings: Record<string, unknown>,
  domains: string[],
): Promise<{ ok: boolean; data?: Array<{ domain: string; available: boolean; premium: boolean; invalid: boolean }>; message: string }> {
  const provider = registrarProvider(settings);
  if (provider === 'namesilo') {
    const checked = await nameSiloFromSettings(settings).checkAvailability(domains);
    if (!checked.ok || !checked.data) {
      return { ok: false, message: checked.detail || 'NameSilo availability could not be confirmed.' };
    }
    return { ok: true, message: 'NameSilo availability checked.', data: checked.data };
  }
  const { checkSelectedAvailability } = await import('@/lib/domains/registrarLive');
  return checkSelectedAvailability(settings, domains);
}

async function writeRegistrarState(
  admin: AdminLike,
  service: Record<string, unknown>,
  patch: Record<string, unknown>,
  registrar: RegistrarRecord,
) {
  const specs =
    service.specs_json && typeof service.specs_json === 'object'
      ? { ...(service.specs_json as Record<string, unknown>) }
      : {};
  specs.registrar = registrar;
  const update = { ...patch, specs_json: specs, updated_at: new Date().toISOString() };
  const { data: written, error } = await admin.from('hosting_services').update(update).eq('id', service.id).select('id');
  if (!error && written?.length) return;
  const { withPgClient } = await import('@/lib/db/pgFallback');
  await withPgClient((client) => client.query(
    `UPDATE public.hosting_services
     SET specs_json = $2::jsonb,
         status = COALESCE($3, status),
         setup_status = COALESCE($4, setup_status),
         domain = COALESCE($5, domain),
         hostname = COALESCE($6, hostname),
         updated_at = now()
     WHERE id = $1`,
    [
      service.id,
      JSON.stringify(specs),
      patch.status ?? null,
      patch.setup_status ?? null,
      patch.domain ?? null,
      patch.hostname ?? null,
    ],
  ));
}

async function reconcileRegistered(client: NameSiloClient, domain: string) {
  const info = await client.getDomainInfo(domain);
  if (info.ok && info.data) return info.data;
  return null;
}

async function paidTransferId(admin: AdminLike, orderId: unknown): Promise<string> {
  if (!orderId) return '';
  const { data: loaded } = await admin.from('hosting_orders').select('notes').eq('id', orderId).maybeSingle();
  const order = loaded || await pgFindOneByColumn('hosting_orders', 'id', String(orderId)).catch(() => null);
  try {
    const notes = typeof order?.notes === 'string' ? JSON.parse(order.notes) : order?.notes;
    return notes?.domain_operation === 'transfer' ? text(notes.domain_transfer_id) : '';
  } catch {
    return '';
  }
}

async function logFulfillment(serviceId: string, operation: 'register' | 'renew', result: { ok: boolean; message: string }, summary: Record<string, unknown>) {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    await withPgClient((client) => client.query(
      `INSERT INTO public.domain_operations (service_id, user_id, domain, operation, idempotency_key, status, request_summary, response_detail, actor, completed_at)
       SELECT id, user_id, lower(coalesce(domain, hostname, '')), $2, $3, $4, $5::jsonb, $6, 'system', now()
       FROM public.hosting_services WHERE id = $1 ON CONFLICT (idempotency_key) DO NOTHING`,
      [serviceId, operation, `${operation}:${serviceId}:${Date.now()}`, result.ok ? 'completed' : 'failed', JSON.stringify(summary), result.message.slice(0, 500)],
    ));
  } catch {
    // Logging must not change the registrar outcome.
  }
}

export async function registerPaidDomain(
  admin: AdminLike,
  serviceId: string,
): Promise<{ ok: boolean; message: string }> {
  const result = await runRegistration(admin, serviceId);
  if (!['Domain is already registered.', 'Service not found', 'This service is not a domain registration.', 'Transfer paid and waiting for staff review.'].includes(result.message)) {
    await logFulfillment(serviceId, 'register', result, {});
  }
  return result;
}

async function runRegistration(
  admin: AdminLike,
  serviceId: string,
): Promise<{ ok: boolean; message: string }> {
  const { data: loaded } = await admin.from('hosting_services').select('*').eq('id', serviceId).maybeSingle();
  const service = loaded || await pgFindOneByColumn('hosting_services', 'id', serviceId).catch(() => null);
  if (!service) return { ok: false, message: 'Service not found' };
  if (!isDomainService(service)) return { ok: false, message: 'This service is not a domain registration.' };

  const existing = registrarSummary(service);
  if (existing?.status === 'registered') {
    return { ok: true, message: 'Domain is already registered.' };
  }

  const transferId = await paidTransferId(admin, service.order_id);
  if (transferId) {
    const { markTransferPaid } = await import('@/lib/domains/domainControl');
    const state = await markTransferPaid(admin, transferId, serviceId);
    if (state === 'completed') return syncDomainService(admin, serviceId);
    await writeRegistrarState(admin, service, { status: 'pending_provisioning', setup_status: 'awaiting_credentials' }, {
      provider: registrarReadiness(await loadRegistrarSettings(admin)).provider,
      status: 'transfer_pending',
      message: 'Transfer paid and waiting for staff review.',
      checked_at: new Date().toISOString(),
    });
    return { ok: false, message: 'Transfer paid and waiting for staff review.' };
  }

  if (service.user_id && !existing) {
    const { loadPreferences, setDomainAutoRenew } = await import('@/lib/domains/pricingStore');
    const prefs = await loadPreferences(String(service.user_id));
    if (!prefs.autoRenew) await setDomainAutoRenew(String(service.user_id), serviceId, false).catch(() => false);
  }

  const settings = await loadRegistrarSettings(admin);
  const ready = registrarReadiness(settings);
  const domain = normalizeDomainName(service.domain || service.hostname);
  if (!isRegistrableDomain(domain)) {
    await writeRegistrarState(admin, service, {}, {
      provider: ready.provider,
      status: 'failed',
      message: 'Domain name is missing on the service.',
      checked_at: new Date().toISOString(),
    });
    return { ok: false, message: 'Domain name is missing on the service.' };
  }


  if (!ready.live) {
    await writeRegistrarState(admin, service, {
      status: 'pending_provisioning',
      setup_status: 'awaiting_credentials',
    }, {
      provider: ready.provider,
      status: 'staff',
      message: ready.message,
      checked_at: new Date().toISOString(),
    });
    return { ok: false, message: ready.message };
  }

  if (ready.provider !== 'namesilo') {
    return runSelectedRegistration(admin, service, settings, ready, domain);
  }

  const client = nameSiloFromSettings(settings);
  const already = await reconcileRegistered(client, domain);
  if (already) {
    await writeRegistrarState(admin, service, {
      status: 'active',
      setup_status: 'ready',
      domain,
      hostname: domain,
    }, {
      provider: 'namesilo',
      status: 'registered',
      expires: already.expires,
      nameservers: already.nameservers,
      privacy: already.privacy,
      locked: already.locked,
      message: 'Domain is already in the NameSilo account.',
      checked_at: new Date().toISOString(),
      environment: client.environment,
    });
    return { ok: true, message: 'Domain is already registered.' };
  }

  const { domainYearsFromTermMonths } = await import('@/lib/admin/renewalTerm');
  let years = 1;
  if (service.order_id) {
    const { data: loadedOrder } = await admin.from('hosting_orders').select('term_months').eq('id', service.order_id).maybeSingle();
    const order = loadedOrder || await pgFindOneByColumn('hosting_orders', 'id', String(service.order_id)).catch(() => null);
    years = domainYearsFromTermMonths(order?.term_months);
  }
  const registered = await client.registerDomain(domain, years);
  if (registered.ok && service.user_id) {
    const { loadPreferences } = await import('@/lib/domains/pricingStore');
    const prefs = await loadPreferences(String(service.user_id));
    if (prefs.nameservers.length >= 2) await client.changeNameServers(domain, prefs.nameservers);
    if (!prefs.privacy) await client.setPrivacy(domain, false);
    if (prefs.lockOnRegister) await client.setDomainLock(domain, true);
  }
  if (!registered.ok) {
    const reconciled = registered.pending ? await reconcileRegistered(client, domain) : null;
    if (reconciled) {
      await writeRegistrarState(admin, service, {
        status: 'active',
        setup_status: 'ready',
        domain,
        hostname: domain,
      }, {
        provider: 'namesilo',
        status: 'registered',
        code: registered.code,
        expires: reconciled.expires,
        nameservers: reconciled.nameservers,
        privacy: reconciled.privacy,
        locked: reconciled.locked,
        message: 'Registration confirmed after NameSilo returned a pending result.',
        checked_at: new Date().toISOString(),
        environment: client.environment,
      });
      return { ok: true, message: 'Domain registered.' };
    }
    await writeRegistrarState(admin, service, {
      status: 'pending_provisioning',
      setup_status: 'awaiting_credentials',
    }, {
      provider: 'namesilo',
      status: registered.pending ? 'pending' : 'failed',
      code: registered.code,
      message: registered.detail || 'NameSilo registration did not complete.',
      checked_at: new Date().toISOString(),
      environment: client.environment,
    });
    return { ok: false, message: registered.detail || 'NameSilo registration did not complete.' };
  }

  const info = await reconcileRegistered(client, domain);
  const note =
    registered.code === '301'
      ? 'Registered. NameSilo nameservers were used because the requested hosts were not accepted.'
      : registered.code === '302'
        ? 'Registered. NameSilo default contact profile was used.'
        : 'Registered at NameSilo.';
  await writeRegistrarState(admin, service, {
    status: 'active',
    setup_status: 'ready',
    domain,
    hostname: domain,
  }, {
    provider: 'namesilo',
    status: 'registered',
    code: registered.code,
    expires: info?.expires,
    nameservers: info?.nameservers,
    privacy: info?.privacy ?? true,
    locked: info?.locked,
    message: note,
    checked_at: new Date().toISOString(),
    environment: client.environment,
  });
  return { ok: true, message: note };
}

async function runSelectedRegistration(
  admin: AdminLike,
  service: Record<string, unknown>,
  settings: Record<string, unknown>,
  ready: RegistrarReadiness,
  domain: string,
): Promise<{ ok: boolean; message: string }> {
  const { registerSelectedDomain, syncSelectedDomain, applySelectedRegistrationPrefs } = await import('@/lib/domains/registrarLive');
  const already = await syncSelectedDomain(settings, domain);
  if (already.ok) {
    await writeRegistrarState(admin, service, {
      status: 'active',
      setup_status: 'ready',
      domain,
      hostname: domain,
    }, {
      provider: ready.provider,
      status: 'registered',
      expires: already.expires,
      nameservers: already.nameservers,
      message: `Domain is already in the ${ready.provider} account.`,
      checked_at: new Date().toISOString(),
      environment: ready.sandbox ? 'sandbox' : 'live',
    });
    return { ok: true, message: 'Domain is already registered.' };
  }

  const { domainYearsFromTermMonths } = await import('@/lib/admin/renewalTerm');
  let years = 1;
  if (service.order_id) {
    const { data: loadedOrder } = await admin.from('hosting_orders').select('term_months').eq('id', service.order_id).maybeSingle();
    const order = loadedOrder || await pgFindOneByColumn('hosting_orders', 'id', String(service.order_id)).catch(() => null);
    years = domainYearsFromTermMonths(order?.term_months);
  }

  const { loadPreferences } = await import('@/lib/domains/pricingStore');
  const prefs = service.user_id ? await loadPreferences(String(service.user_id)) : { nameservers: [] as string[], privacy: true };
  const registered = await registerSelectedDomain(settings, domain, years, prefs.nameservers);
  if (registered.ok && service.user_id) {
    await applySelectedRegistrationPrefs(settings, domain, {
      nameservers: prefs.nameservers,
      privacy: prefs.privacy,
    }).catch(() => undefined);
  }
  if (!registered.ok) {
    const reconciled = registered.pending ? await syncSelectedDomain(settings, domain) : { ok: false as const };
    if (reconciled.ok) {
      await writeRegistrarState(admin, service, {
        status: 'active',
        setup_status: 'ready',
        domain,
        hostname: domain,
      }, {
        provider: ready.provider,
        status: 'registered',
        expires: reconciled.expires,
        nameservers: reconciled.nameservers,
        message: `Registration confirmed after ${ready.provider} returned a pending result.`,
        checked_at: new Date().toISOString(),
        environment: ready.sandbox ? 'sandbox' : 'live',
      });
      return { ok: true, message: 'Domain registered.' };
    }
    await writeRegistrarState(admin, service, {
      status: 'pending_provisioning',
      setup_status: 'awaiting_credentials',
    }, {
      provider: ready.provider,
      status: registered.pending ? 'pending' : 'failed',
      message: registered.message || `${ready.provider} registration did not complete.`,
      checked_at: new Date().toISOString(),
      environment: ready.sandbox ? 'sandbox' : 'live',
    });
    return { ok: false, message: registered.message || `${ready.provider} registration did not complete.` };
  }

  const info = await syncSelectedDomain(settings, domain);
  await writeRegistrarState(admin, service, {
    status: 'active',
    setup_status: 'ready',
    domain,
    hostname: domain,
  }, {
    provider: ready.provider,
    status: 'registered',
    expires: info.expires || registered.expires,
    nameservers: info.nameservers || registered.nameservers,
    message: registered.message,
    checked_at: new Date().toISOString(),
    environment: ready.sandbox ? 'sandbox' : 'live',
  });
  return { ok: true, message: registered.message };
}

export async function renewPaidDomain(admin: AdminLike, serviceId: string, years = 1, logged = false): Promise<{ ok: boolean; message: string }> {
  const result = await runRenewal(admin, serviceId, years);
  if (!logged && result.message !== 'Not a domain service.') await logFulfillment(serviceId, 'renew', result, { years });
  return result;
}

async function runRenewal(admin: AdminLike, serviceId: string, years: number): Promise<{ ok: boolean; message: string }> {
  const { data: loaded } = await admin.from('hosting_services').select('*').eq('id', serviceId).maybeSingle();
  const service = loaded || await pgFindOneByColumn('hosting_services', 'id', serviceId).catch(() => null);
  if (!service || !isDomainService(service)) return { ok: true, message: 'Not a domain service.' };
  const domain = normalizeDomainName(service.domain || service.hostname);
  const settings = await loadRegistrarSettings(admin);
  const ready = registrarReadiness(settings);
  if (!ready.live || !isRegistrableDomain(domain)) {
    return { ok: false, message: ready.live ? 'Domain name is missing.' : ready.message };
  }
  const termYears = Math.min(10, Math.max(1, Math.trunc(Number(years) || 1)));
  if (ready.provider !== 'namesilo') {
    const { renewSelectedDomain, syncSelectedDomain } = await import('@/lib/domains/registrarLive');
    const before = await syncSelectedDomain(settings, domain);
    const renewed = await renewSelectedDomain(settings, domain, termYears);
    const after = await syncSelectedDomain(settings, domain);
    const expiryMoved = Boolean(before.expires && after.expires && before.expires !== after.expires);
    if (!renewed.ok && !expiryMoved) {
      await writeRegistrarState(admin, service, {}, {
        ...(registrarSummary(service) || { provider: ready.provider, status: 'renew_failed', checked_at: new Date().toISOString() }),
        provider: ready.provider,
        status: 'renew_failed',
        message: renewed.message || `${ready.provider} renewal did not complete.`,
        checked_at: new Date().toISOString(),
        environment: ready.sandbox ? 'sandbox' : 'live',
      });
      return { ok: false, message: renewed.message || `${ready.provider} renewal did not complete.` };
    }
    await writeRegistrarState(admin, service, {}, {
      provider: ready.provider,
      status: 'registered',
      expires: after.expires || before.expires,
      nameservers: after.nameservers || before.nameservers,
      message: renewed.message || `Renewed at ${ready.provider}.`,
      checked_at: new Date().toISOString(),
      environment: ready.sandbox ? 'sandbox' : 'live',
    });
    return { ok: true, message: renewed.message || `Renewed at ${ready.provider}.` };
  }
  const client = nameSiloFromSettings(settings);
  const before = await client.getDomainInfo(domain);
  const renewed = await client.renewDomain(domain, termYears);
  const after = await client.getDomainInfo(domain);
  const expiryMoved = Boolean(before.data?.expires && after.data?.expires && before.data.expires !== after.data.expires);
  if (!renewed.ok && !expiryMoved) {
    await writeRegistrarState(admin, service, {}, {
      ...(registrarSummary(service) || { provider: 'namesilo', status: 'renew_failed', checked_at: new Date().toISOString() }),
      provider: 'namesilo',
      status: 'renew_failed',
      code: renewed.code,
      message: renewed.detail || 'NameSilo renewal did not complete.',
      checked_at: new Date().toISOString(),
      environment: client.environment,
    });
    return { ok: false, message: renewed.detail || 'NameSilo renewal did not complete.' };
  }
  await writeRegistrarState(admin, service, {}, {
    provider: 'namesilo',
    status: 'registered',
    code: renewed.code || '300',
    expires: after.data?.expires || before.data?.expires,
    nameservers: after.data?.nameservers || before.data?.nameservers,
    privacy: after.data?.privacy,
    locked: after.data?.locked ?? before.data?.locked,
    message: 'Renewed at NameSilo.',
    checked_at: new Date().toISOString(),
    environment: client.environment,
  });
  return { ok: true, message: 'Renewed at NameSilo.' };
}

/** One-year renewal price for a domain service, or null when the service is not a domain. */
export async function domainInvoiceRenewal(admin: AdminLike, serviceId: string): Promise<{ paise: number; years: number } | null> {
  const { data: service } = await admin.from('hosting_services').select('*').eq('id', serviceId).maybeSingle();
  if (!service || !isDomainService(service) || !service.user_id) return null;
  const { tldForDomain } = await import('@/lib/domains/catalog');
  const { loadPriceBook, serverQuote } = await import('@/lib/domains/pricingStore');
  const planId = text(service.plan_id) || tldForDomain(normalizeDomainName(service.domain || service.hostname))?.planId || '';
  const ctx = await loadPriceBook(String(service.user_id));
  if (!ctx.config.available) return null;
  const quote = serverQuote(ctx, planId, 'renew', 1, registrarSummary(service)?.expires);
  return quote ? { paise: quote.totalPaise, years: quote.years } : null;
}

/** Renew at the registrar once per settled renewal invoice. */
export async function renewDomainForInvoice(admin: AdminLike, serviceId: string, invoiceKey: string): Promise<void> {
  const { data: service } = await admin.from('hosting_services').select('*').eq('id', serviceId).maybeSingle();
  if (!service || !isDomainService(service)) return;
  const { withPgClient } = await import('@/lib/db/pgFallback');
  const domain = normalizeDomainName(service.domain || service.hostname);
  const key = `invoice-renew:${invoiceKey}`;
  const claimed = await withPgClient(async (client) => {
    const res = await client.query(
      `INSERT INTO public.domain_operations (service_id, user_id, domain, operation, idempotency_key, status, actor)
       VALUES ($1, $2, $3, 'renew', $4, 'started', 'system') ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
      [serviceId, service.user_id || null, domain, key],
    );
    return res.rows?.[0]?.id as string | undefined;
  }).catch(() => undefined);
  if (!claimed) return;
  const priced = await domainInvoiceRenewal(admin, serviceId);
  const result = await renewPaidDomain(admin, serviceId, priced?.years || 1, true);
  await withPgClient((client) => client.query(
    'UPDATE public.domain_operations SET status = $2, response_detail = $3, completed_at = now() WHERE id = $1',
    [claimed, result.ok ? 'completed' : 'failed', result.message],
  )).catch(() => null);
}

export async function syncDomainService(admin: AdminLike, serviceId: string): Promise<{ ok: boolean; message: string }> {
  const { data: service } = await admin.from('hosting_services').select('*').eq('id', serviceId).maybeSingle();
  if (!service || !isDomainService(service)) return { ok: false, message: 'This service is not a domain registration.' };
  const domain = normalizeDomainName(service.domain || service.hostname);
  const settings = await loadRegistrarSettings(admin);
  const ready = registrarReadiness(settings);
  if (!ready.live) return { ok: false, message: ready.message };
  if (ready.provider !== 'namesilo') {
    const { syncSelectedDomain } = await import('@/lib/domains/registrarLive');
    const info = await syncSelectedDomain(settings, domain);
    if (!info.ok) {
      return { ok: false, message: info.message || `${ready.provider} has no record of this domain on the account.` };
    }
    await writeRegistrarState(admin, service, {
      status: 'active',
      setup_status: 'ready',
    }, {
      provider: ready.provider,
      status: 'registered',
      expires: info.expires,
      nameservers: info.nameservers,
      message: info.message,
      checked_at: new Date().toISOString(),
      environment: ready.sandbox ? 'sandbox' : 'live',
    });
    return { ok: true, message: info.message };
  }
  const client = nameSiloFromSettings(settings);
  const info = await client.getDomainInfo(domain);
  if (!info.ok || !info.data) {
    return { ok: false, message: info.detail || 'NameSilo has no record of this domain on the account.' };
  }
  await writeRegistrarState(admin, service, {
    status: 'active',
    setup_status: 'ready',
  }, {
    provider: 'namesilo',
    status: 'registered',
    expires: info.data.expires,
    nameservers: info.data.nameservers,
    privacy: info.data.privacy,
    locked: info.data.locked,
    message: 'Synced from NameSilo.',
    checked_at: new Date().toISOString(),
    environment: client.environment,
  });
  return { ok: true, message: 'Synced from NameSilo.' };
}

export async function probeRegistrar(settings: Record<string, unknown>, backend: string) {
  const started = Date.now();
  const provider = backend === 'registrar' ? registrarProvider(settings) : backend;
  if (provider === 'namesilo') {
    const client = nameSiloFromSettings(settings);
    if (!client.configured()) {
      return {
        ok: false,
        configured: false,
        reachable: false,
        message: 'NameSilo API key is not saved.',
      };
    }
    const balance = await client.getAccountBalance();
    return {
      ok: balance.ok,
      configured: true,
      reachable: Boolean(balance.code) || balance.ok,
      statusCode: balance.code ? Number(balance.code) || undefined : undefined,
      latencyMs: Date.now() - started,
      message: balance.ok
        ? `NameSilo ${client.environment} authenticated. Account balance ${balance.data?.balance ?? '0'}.`
        : balance.detail || 'NameSilo authentication failed.',
    };
  }
  if (provider === 'namecheap') {
    const user = text(settings.namecheap_api_user);
    const key = text(settings.namecheap_api_key);
    if (!user || !key) {
      return { ok: false, configured: false, reachable: false, message: 'Namecheap API user or key is not saved.' };
    }
    try {
      const { NamecheapClient } = await import('@/lib/domains/namecheap');
      const client = new NamecheapClient(settings);
      const priced = await client.checkAvailability(['example-elsx-probe.com']);
      return {
        ok: priced.success,
        configured: true,
        reachable: true,
        latencyMs: Date.now() - started,
        message: priced.success ? 'Namecheap authenticated.' : priced.error || 'Namecheap authentication failed.',
      };
    } catch (err) {
      return {
        ok: false,
        configured: true,
        reachable: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : 'Namecheap probe failed.',
      };
    }
  }
  const { probeResellerClub } = await import('@/lib/domains/registrarLive');
  return probeResellerClub(settings);
}
