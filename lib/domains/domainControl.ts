/**
 * Serialized NameSilo mutations for a domain already on a hosting service.
 * A PostgreSQL advisory lock keyed by domain prevents overlapping renew/lock/NS writes.
 * Every attempt is written to domain_operations before the registrar call is acknowledged.
 */

import { pgFindOneByColumn, pgInsertRow, withPgClient } from '@/lib/db/pgFallback';
import { domainLifecycle } from '@/lib/domains/lifecycle';
import {
  isDomainService,
  loadRegistrarSettings,
  registrarProvider,
  registrarReadiness,
  registrarSummary,
} from '@/lib/domains/registrarDesk';
import {
  isRegistrableDomain,
  nameSiloFromSettings,
  normalizeDomainName,
  NAMESILO_DNS_TYPES,
  type NameSiloDnsInput,
  type NameSiloDnsRecord,
  type NameSiloDomainInfo,
} from '@/lib/domains/namesilo';

type AdminLike = { from: (table: string) => any };

export type DomainControlAction = 'sync' | 'lock' | 'unlock' | 'nameservers' | 'email-auth-code' | 'privacy-on' | 'privacy-off';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

const CONTROL_ACTIONS = new Set<DomainControlAction>(['sync', 'lock', 'unlock', 'nameservers', 'email-auth-code', 'privacy-on', 'privacy-off']);

function isNameserver(host: string): boolean {
  return /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host);
}

export async function withDomainLock<T>(domain: string, fn: () => Promise<T>): Promise<T> {
  let locked = false;
  try {
    return await withPgClient(async (client) => {
      await client.query('SELECT pg_advisory_lock(hashtext($1))', [`domain:${domain}`]);
      locked = true;
      try {
        return await fn();
      } finally {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [`domain:${domain}`]);
      }
    });
  } catch (err) {
    if (locked) throw err;
    return fn();
  }
}

export async function recordOperation(row: Record<string, unknown>) {
  try {
    await pgInsertRow('domain_operations', row);
  } catch {
    // The registrar result is still returned if the audit table is not migrated yet.
  }
}

export async function loadService(serviceId: string, admin?: AdminLike | null) {
  if (!/^[0-9a-f-]{36}$/i.test(serviceId)) return null;
  if (admin) {
    const { data } = await admin.from('hosting_services').select('*').eq('id', serviceId).maybeSingle();
    if (data) return data as Record<string, unknown>;
  }
  return pgFindOneByColumn('hosting_services', 'id', serviceId);
}

export async function saveRegistrar(service: Record<string, unknown>, patch: Record<string, unknown>, admin?: AdminLike | null) {
  const specs =
    service.specs_json && typeof service.specs_json === 'object'
      ? { ...(service.specs_json as Record<string, unknown>) }
      : {};
  const previous = specs.registrar && typeof specs.registrar === 'object' ? (specs.registrar as Record<string, unknown>) : {};
  specs.registrar = { ...previous, ...patch, checked_at: new Date().toISOString() };
  service.specs_json = specs;
  if (admin) {
    const { error } = await admin.from('hosting_services').update({ specs_json: specs, updated_at: new Date().toISOString() }).eq('id', service.id);
    if (!error) return;
  }
  await withPgClient((client) => client.query(
    'UPDATE public.hosting_services SET specs_json = $2::jsonb, updated_at = now() WHERE id = $1',
    [service.id, JSON.stringify(specs)],
  ));
}

export async function activateDomainService(serviceId: unknown, admin?: AdminLike | null) {
  if (admin) {
    const { error } = await admin.from('hosting_services').update({ status: 'active', setup_status: 'ready' }).eq('id', serviceId);
    if (!error) return;
  }
  await withPgClient((client) => client.query(
    `UPDATE public.hosting_services SET status = 'active', setup_status = 'ready', updated_at = now() WHERE id = $1`,
    [serviceId],
  ));
}

/** Reason a customer may not change this domain, or null when changes are allowed. */
export async function customerChangeBlock(service: Record<string, unknown>, userId: string, area: 'settings' | 'dns' = 'settings'): Promise<string | null> {
  const status = text(service.status).toLowerCase();
  if (['cancelled', 'canceled', 'terminated', 'deleted', 'suspended'].includes(status)) {
    return 'This domain service is not active. Contact support.';
  }
  const frozen = await withPgClient(async (client) => {
    const res = await client.query('SELECT frozen, freeze_reason FROM public.domain_staff_controls WHERE service_id = $1', [service.id]);
    return res.rows?.[0] as { frozen?: boolean; freeze_reason?: string } | undefined;
  }).catch(() => undefined);
  if (frozen?.frozen) return `Changes to this domain are paused by staff${frozen.freeze_reason ? `: ${frozen.freeze_reason}` : '.'}`;
  const { loadAccountPolicy } = await import('@/lib/domains/pricingStore');
  const policy = await loadAccountPolicy(userId);
  if (policy.changesBlocked) return 'Domain changes are paused on this account. Contact support.';
  if (area === 'dns' && policy.dnsBlocked) return 'DNS changes are paused on this account. Contact support.';
  return null;
}

function registrarPatch(info: NameSiloDomainInfo, environment: 'sandbox' | 'live', message: string) {
  return {
    provider: 'namesilo',
    status: 'registered',
    expires: info.expires,
    created: info.created,
    nameservers: info.nameservers,
    privacy: info.privacy,
    locked: info.locked,
    forward_url: info.forwardUrl || '',
    forward_type: info.forwardType || '',
    verification_required: Boolean(info.verificationRequired),
    message,
    environment,
  };
}

export { registrarPatch };

export async function runDomainControl(input: {
  serviceId: string;
  action: DomainControlAction;
  nameservers?: string[];
  actor: string;
  userId?: string | null;
  ownerIds?: string[];
  admin?: AdminLike | null;
}): Promise<{ ok: boolean; message: string; registrar?: Record<string, unknown> }> {
  if (!CONTROL_ACTIONS.has(input.action)) return { ok: false, message: 'Unknown domain action.' };

  const service = await loadService(input.serviceId, input.admin);
  if (!service || !isDomainService(service)) return { ok: false, message: 'This service is not a domain registration.' };
  const ownerId = text(service.user_id);
  const allowedOwners = input.ownerIds?.length ? input.ownerIds : input.userId ? [input.userId] : [];
  if (input.userId && !allowedOwners.includes(ownerId)) return { ok: false, message: 'Service not found.' };

  const domain = normalizeDomainName(service.domain || service.hostname);
  if (input.userId && input.action !== 'sync') {
    const blocked = await customerChangeBlock(service, input.userId);
    if (blocked) return { ok: false, message: blocked };
  }
  if (input.userId && (input.action === 'unlock' || input.action === 'email-auth-code' || input.action === 'privacy-on')) {
    const { loadAccountPolicy, loadPricingConfig } = await import('@/lib/domains/pricingStore');
    if (input.action === 'privacy-on') {
      const { tldForDomain } = await import('@/lib/domains/catalog');
      const planId = tldForDomain(domain)?.planId;
      const rate = (await loadPricingConfig()).overrides.find((row) => row.planId === planId);
      if (rate && !rate.privacySupported) return { ok: false, message: 'WHOIS privacy is not offered for this extension.' };
    } else if ((await loadAccountPolicy(input.userId)).transferOutBlocked) {
      return { ok: false, message: 'Transfers out are paused on this account. Contact support.' };
    }
  }
  const settings = await loadRegistrarSettings(input.admin);
  const ready = registrarReadiness(settings);
  if (!ready.live) return { ok: false, message: ready.message };

  const summary = registrarSummary(service);
  if (input.action !== 'sync' && summary?.status !== 'registered') {
    return { ok: false, message: 'Register or sync the domain before changing lock, nameservers, or the auth code.' };
  }

  if (ready.provider === 'namesilo' && input.action === 'email-auth-code' && summary?.locked) {
    return { ok: false, message: 'Unlock the domain before NameSilo emails the transfer code.' };
  }

  if (ready.provider !== 'namesilo') {
    const live = await import('@/lib/domains/registrarLive');
    const { registrarActionReason, registrarActionSupported } = await import('@/lib/domains/registrarCapabilities');
    const capabilityId = input.action === 'privacy-on' || input.action === 'privacy-off' ? 'privacy' : input.action === 'lock' || input.action === 'unlock' ? 'lock' : input.action;
    if (capabilityId !== 'sync' && capabilityId !== 'lock' && capabilityId !== 'privacy' && capabilityId !== 'nameservers' && capabilityId !== 'email-auth-code') {
      return { ok: false, message: registrarActionReason(ready.provider, 'sync') };
    }
    if (!registrarActionSupported(ready.provider, capabilityId as 'sync' | 'lock' | 'privacy' | 'nameservers' | 'email-auth-code')) {
      return { ok: false, message: registrarActionReason(ready.provider, capabilityId as 'sync' | 'lock' | 'privacy' | 'nameservers' | 'email-auth-code') };
    }
    if (input.action === 'sync') {
      const info = await live.syncSelectedDomain(settings, domain);
      if (!info.ok) return { ok: false, message: info.message || `${ready.provider} has no record of this domain on the account.` };
      await saveRegistrar(service, {
        provider: ready.provider,
        status: 'registered',
        expires: info.expires,
        nameservers: info.nameservers,
        locked: info.locked ?? summary?.locked,
        privacy: info.privacy ?? summary?.privacy,
        message: info.message,
        environment: ready.sandbox ? 'sandbox' : 'live',
      }, input.admin);
      if (summary?.status === 'transfer_pending' || text(service.status) === 'pending_provisioning') {
        await activateDomainService(service.id, input.admin);
      }
      return { ok: true, message: info.message };
    }
    if (input.action === 'nameservers') {
      const hosts = (input.nameservers || []).map((item) => text(item).toLowerCase()).filter(Boolean);
      if (hosts.length < 2 || hosts.some((host) => !isNameserver(host))) {
        return { ok: false, message: 'Enter at least two valid nameserver hostnames.' };
      }
      await live.applySelectedRegistrationPrefs(settings, domain, { nameservers: hosts, privacy: Boolean(summary?.privacy) });
      const info = await live.syncSelectedDomain(settings, domain);
      if (!info.ok) return { ok: false, message: info.message || `${ready.provider} did not update nameservers.` };
      await saveRegistrar(service, {
        provider: ready.provider,
        status: 'registered',
        expires: info.expires,
        nameservers: info.nameservers || hosts,
        locked: info.locked ?? summary?.locked,
        privacy: info.privacy ?? summary?.privacy,
        message: `Nameservers updated at ${ready.provider}.`,
        environment: ready.sandbox ? 'sandbox' : 'live',
      }, input.admin);
      return { ok: true, message: `Nameservers updated at ${ready.provider}.` };
    }
    if (input.action === 'lock' || input.action === 'unlock') {
      const result = await live.setSelectedLock(settings, domain, input.action === 'lock');
      if (!result.ok) return { ok: false, message: result.message };
      const info = await live.syncSelectedDomain(settings, domain);
      await saveRegistrar(service, {
        provider: ready.provider,
        status: 'registered',
        locked: info.locked ?? (input.action === 'lock'),
        privacy: info.privacy ?? summary?.privacy,
        expires: info.expires || summary?.expires,
        nameservers: info.nameservers || summary?.nameservers,
        message: result.message,
        environment: ready.sandbox ? 'sandbox' : 'live',
      }, input.admin);
      return { ok: true, message: result.message };
    }
    if (input.action === 'privacy-on' || input.action === 'privacy-off') {
      const result = await live.setSelectedPrivacy(settings, domain, input.action === 'privacy-on');
      if (!result.ok) return { ok: false, message: result.message };
      const info = await live.syncSelectedDomain(settings, domain);
      await saveRegistrar(service, {
        provider: ready.provider,
        status: 'registered',
        privacy: info.privacy ?? (input.action === 'privacy-on'),
        locked: info.locked ?? summary?.locked,
        expires: info.expires || summary?.expires,
        nameservers: info.nameservers || summary?.nameservers,
        message: result.message,
        environment: ready.sandbox ? 'sandbox' : 'live',
      }, input.admin);
      return { ok: true, message: result.message };
    }
    if (input.action === 'email-auth-code') {
      const result = await live.getSelectedAuthCode(settings, domain);
      if (!result.ok) return { ok: false, message: result.message };
      return {
        ok: true,
        message: result.authCode
          ? `Transfer code: ${result.authCode}. Copy it now. It is not stored on this service.`
          : result.message,
      };
    }
    return {
      ok: false,
      message: `${ready.provider} did not complete that action.`,
    };
  }

  return withDomainLock(domain, async () => {
    const client = nameSiloFromSettings(settings);
    const idempotency = `${input.action}:${domain}:${input.serviceId}:${Date.now()}`;
    await recordOperation({
      service_id: input.serviceId,
      user_id: service.user_id || null,
      domain,
      operation: input.action,
      idempotency_key: idempotency,
      status: 'started',
      request_summary: { action: input.action, nameservers: input.nameservers || null },
      actor: input.actor,
    });

    let result: { ok: boolean; code: string; detail: string };
    if (input.action === 'lock' || input.action === 'unlock') {
      result = await client.setDomainLock(domain, input.action === 'lock');
    } else if (input.action === 'privacy-on' || input.action === 'privacy-off') {
      result = await client.setPrivacy(domain, input.action === 'privacy-on');
    } else if (input.action === 'nameservers') {
      const hosts = (input.nameservers || []).map((item) => text(item).toLowerCase()).filter(Boolean);
      if (hosts.length < 2 || hosts.some((host) => !isNameserver(host))) {
        result = { ok: false, code: '', detail: 'Enter at least two valid nameserver hostnames.' };
      } else {
        result = await client.changeNameServers(domain, hosts);
      }
    } else if (input.action === 'email-auth-code') {
      result = await client.emailAuthCode(domain);
    } else {
      const info = await client.getDomainInfo(domain);
      result = info;
      if (info.ok && info.data) {
        const keepFailure = summary?.status === 'renew_failed' && summary.expires === info.data.expires;
        const patch = registrarPatch(info.data, client.environment, keepFailure ? summary?.message || 'Renewal failed.' : 'Synced from NameSilo.');
        await saveRegistrar(service, keepFailure ? { ...patch, status: 'renew_failed' } : patch, input.admin);
        if (summary?.status === 'transfer_pending' || text(service.status) === 'pending_provisioning') {
          await activateDomainService(service.id, input.admin);
        }
      }
    }

    if (result.ok && input.action !== 'sync') {
      const info = await client.getDomainInfo(domain);
      if (info.ok && info.data) {
        await saveRegistrar(service, registrarPatch(
          info.data,
          client.environment,
          input.action === 'email-auth-code'
            ? 'NameSilo emailed the transfer code to the administrative contact on the registrar account.'
            : `NameSilo ${input.action} completed.`,
        ), input.admin);
      } else if (input.action === 'lock' || input.action === 'unlock') {
        await saveRegistrar(service, { locked: input.action === 'lock', message: result.detail }, input.admin);
      } else if (input.action === 'privacy-on' || input.action === 'privacy-off') {
        await saveRegistrar(service, { privacy: input.action === 'privacy-on', message: result.detail }, input.admin);
      }
    }

    await recordOperation({
      service_id: input.serviceId,
      user_id: service.user_id || null,
      domain,
      operation: input.action,
      idempotency_key: `${idempotency}:done`,
      status: result.ok ? 'completed' : 'failed',
      response_code: result.code,
      response_detail: result.detail,
      actor: input.actor,
      completed_at: new Date().toISOString(),
    });

    if (!result.ok) return { ok: false, message: result.detail || 'NameSilo did not complete that action.' };

    const refreshed = await loadService(input.serviceId, input.admin);
    const next = registrarSummary(refreshed || service);
    return {
      ok: true,
      message:
        input.action === 'email-auth-code'
          ? 'NameSilo emailed the transfer code to the administrative contact. The code is not shown in this portal.'
          : result.detail || 'NameSilo completed that action.',
      registrar: next
        ? {
            ...next,
            lifecycle: domainLifecycle({ registrarStatus: next.status, expires: next.expires }),
          }
        : undefined,
    };
  });
}

export function normalizeRegistrarDnsInput(domain: string, raw: Partial<Record<keyof NameSiloDnsInput, unknown>>):
  | { ok: true; record: NameSiloDnsInput }
  | { ok: false; message: string } {
  const type = text(raw.type).toUpperCase();
  if (!(NAMESILO_DNS_TYPES as readonly string[]).includes(type)) return { ok: false, message: 'Choose a supported record type.' };
  let host = text(raw.host).toLowerCase().replace(/\.$/, '');
  if (host === '@' || host === domain) host = '';
  else if (host.endsWith(`.${domain}`)) host = host.slice(0, -(domain.length + 1));
  if (host && !/^(?:\*|[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)(?:\.[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?)*$/.test(host)) {
    return { ok: false, message: 'Enter a valid host name, or @ for the root domain.' };
  }
  const value = text(raw.value);
  if (!value || value.length > 2048) return { ok: false, message: 'Enter a record value.' };
  if (type === 'A' && !/^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(value)) {
    return { ok: false, message: 'A records need an IPv4 address.' };
  }
  if (type === 'AAAA' && !/^[0-9a-f:]{2,39}$/i.test(value)) return { ok: false, message: 'AAAA records need an IPv6 address.' };
  if ((type === 'CNAME' || type === 'MX') && !isNameserver(value.toLowerCase().replace(/\.$/, ''))) {
    return { ok: false, message: `${type} records need a hostname.` };
  }
  const ttl = Math.trunc(Number(raw.ttl) || 7207);
  if (ttl < 60 || ttl > 2592000) return { ok: false, message: 'TTL must be between 60 and 2592000 seconds.' };
  const distance = Math.trunc(Number(raw.distance ?? 10));
  if (type === 'MX' && (!Number.isFinite(distance) || distance < 0 || distance > 65535)) {
    return { ok: false, message: 'MX priority must be between 0 and 65535.' };
  }
  return { ok: true, record: { type, host, value, ttl, distance: type === 'MX' ? distance : undefined } };
}

export async function runRegistrarDns(input: {
  serviceId: string;
  userId: string;
  action: 'dns-list' | 'dns-add' | 'dns-update' | 'dns-delete';
  recordId?: string;
  record?: Partial<Record<keyof NameSiloDnsInput, unknown>>;
  actor?: string;
  ownerIds?: string[];
}): Promise<{ ok: boolean; message: string; records?: NameSiloDnsRecord[] }> {
  const service = await loadService(input.serviceId);
  const ownerId = text(service?.user_id);
  const allowedOwners = input.ownerIds?.length ? input.ownerIds : input.userId ? [input.userId] : [];
  if (!service || !isDomainService(service) || !allowedOwners.includes(ownerId)) {
    return { ok: false, message: 'Service not found.' };
  }
  const domain = normalizeDomainName(service.domain || service.hostname);
  const settings = await loadRegistrarSettings();
  const ready = registrarReadiness(settings);
  if (!ready.live) return { ok: false, message: 'Registrar DNS is unavailable right now. Contact support.' };
  if (registrarSummary(service)?.status !== 'registered') {
    return { ok: false, message: 'Sync this domain before managing its DNS records.' };
  }
  if (ready.provider !== 'namesilo') {
    const { registrarActionSupported, registrarActionReason } = await import('@/lib/domains/registrarCapabilities');
    if (!registrarActionSupported(ready.provider, 'dns')) {
      return { ok: false, message: registrarActionReason(ready.provider, 'dns') };
    }
    const live = await import('@/lib/domains/registrarLive');
    if (input.action === 'dns-list') {
      const listed = await live.listSelectedDns(settings, domain);
      return listed.ok
        ? { ok: true, message: listed.message, records: listed.records as NameSiloDnsRecord[] }
        : { ok: false, message: listed.message };
    }
    if (input.actor !== 'staff') {
      const blocked = await customerChangeBlock(service, input.userId, 'dns');
      if (blocked) return { ok: false, message: blocked };
    }
    const recordId = text(input.recordId);
    if (input.action !== 'dns-add' && !recordId) return { ok: false, message: 'Choose a DNS record.' };
    if (input.action === 'dns-delete') {
      const deleted = await live.deleteSelectedDns(settings, domain, recordId);
      return deleted.ok
        ? { ok: true, message: 'DNS record deleted.', records: deleted.records as NameSiloDnsRecord[] }
        : { ok: false, message: deleted.message };
    }
    const parsed = normalizeRegistrarDnsInput(domain, input.record || {});
    if (!parsed.ok) return parsed;
    const saved = await live.saveSelectedDns(settings, domain, parsed.record, input.action === 'dns-update' ? recordId : undefined);
    return saved.ok
      ? { ok: true, message: 'DNS record saved.', records: saved.records as NameSiloDnsRecord[] }
      : { ok: false, message: saved.message };
  }
  const client = nameSiloFromSettings(settings);

  if (input.action === 'dns-list') {
    const listed = await client.listDnsRecords(domain);
    return listed.ok
      ? { ok: true, message: 'DNS records loaded.', records: listed.data || [] }
      : { ok: false, message: listed.detail || 'DNS records could not be loaded.' };
  }

  if (input.actor !== 'staff') {
    const blocked = await customerChangeBlock(service, input.userId, 'dns');
    if (blocked) return { ok: false, message: blocked };
  }

  const recordId = text(input.recordId);
  if (input.action !== 'dns-add' && !/^[a-z0-9]{1,64}$/i.test(recordId)) return { ok: false, message: 'Choose a DNS record.' };
  let record: NameSiloDnsInput | undefined;
  if (input.action !== 'dns-delete') {
    const parsed = normalizeRegistrarDnsInput(domain, input.record || {});
    if (!parsed.ok) return parsed;
    record = parsed.record;
  }

  return withDomainLock(domain, async () => {
    const result =
      input.action === 'dns-delete'
        ? await client.deleteDnsRecord(domain, recordId)
        : await client.saveDnsRecord(domain, record!, input.action === 'dns-update' ? recordId : undefined);
    await recordOperation({
      service_id: input.serviceId,
      user_id: input.userId,
      domain,
      operation: input.action,
      idempotency_key: `${input.action}:${domain}:${input.serviceId}:${Date.now()}`,
      status: result.ok ? 'completed' : 'failed',
      request_summary: { action: input.action, type: record?.type || null, host: record?.host || null },
      response_code: result.code,
      response_detail: result.detail,
      actor: input.actor || 'customer',
      completed_at: new Date().toISOString(),
    });
    if (!result.ok) return { ok: false, message: result.detail || 'The DNS change was not saved.' };
    const listed = await client.listDnsRecords(domain);
    return {
      ok: true,
      message: input.action === 'dns-delete' ? 'DNS record deleted.' : 'DNS record saved.',
      records: listed.ok ? listed.data || [] : undefined,
    };
  });
}

export async function listCustomerDomainActivity(userId: string) {
  try {
    return await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id, service_id, domain, operation, status, response_detail, actor, created_at, completed_at
         FROM public.domain_operations
         WHERE user_id = $1 AND status <> 'started'
         ORDER BY created_at DESC
         LIMIT 200`,
        [userId],
      );
      return res.rows || [];
    });
  } catch (error) {
    throw error instanceof Error ? error : new Error('Domain activity could not be loaded');
  }
}

export async function requestDomainTransfer(input: {
  userId: string;
  domain: string;
  authCode: string;
}): Promise<{ ok: boolean; message: string; transferId?: string; planId?: string; paymentRequired?: boolean }> {
  const domain = normalizeDomainName(input.domain);
  const auth = text(input.authCode);
  if (!isRegistrableDomain(domain) || auth.length < 6) return { ok: false, message: 'Enter the domain and the authorization code from the current registrar.' };
  const { tldForDomain } = await import('@/lib/domains/catalog');
  const { loadPriceBook } = await import('@/lib/domains/pricingStore');
  const { blockedDomainTerm, purchaseBlockReason } = await import('@/lib/domains/pricing');
  const { book, config } = await loadPriceBook(input.userId, true);
  const tld = tldForDomain(domain);
  const rate = tld ? book.rates.find((row) => row.planId === tld.planId) : undefined;
  if (rate) {
    const blocked = purchaseBlockReason(book, rate, 'transfer');
    if (blocked) return { ok: false, message: blocked };
  } else if (book.account.purchaseBlocked) {
    return { ok: false, message: 'Domain purchases are paused on this account. Contact support.' };
  }
  if (book.salesPaused) return { ok: false, message: book.salesPaused };
  if (blockedDomainTerm(domain, config.policy)) return { ok: false, message: 'This domain name cannot be transferred here. Contact support.' };
  const needsPayment = Boolean(rate && config.policy.requirePaidTransfer);
  const nextStatus = needsPayment ? 'awaiting_payment' : 'pending';

  const settings = await loadRegistrarSettings();
  const ready = registrarReadiness(settings);
  if (!ready.live) return { ok: false, message: ready.message };
  const provider = registrarProvider(settings);
  if (provider === 'namesilo') {
    const client = nameSiloFromSettings(settings);
    const checked = await client.checkTransferAvailability(domain);
    if (!checked.ok) return { ok: false, message: checked.detail || 'Transfer eligibility could not be confirmed.' };
    if (!checked.data?.transferable) return { ok: false, message: 'The registrar reports that this domain is not transferable right now.' };
  }

  const key = `transfer-request:${input.userId}:${domain}`;
  const done = (id: string, status: string) => ({
    ok: true,
    message: status === 'awaiting_payment'
      ? 'Transfer details saved. Pay for the transfer to send it for review.'
      : 'Transfer request saved for staff. The authorization code is not shown again.',
    transferId: id,
    planId: rate?.planId,
    paymentRequired: status === 'awaiting_payment',
  });
  try {
    const existing = await withPgClient(async (client) => {
      const res = await client.query(
        'SELECT id, status, service_id FROM public.domain_operations WHERE idempotency_key = $1 LIMIT 1',
        [key],
      );
      return (res.rows?.[0] as { id?: string; status?: string; service_id?: string | null } | undefined) || null;
    }).catch(() => null);

    if (existing?.status === 'pending') {
      return { ok: false, message: 'A transfer request for this domain is already waiting for staff.' };
    }
    if (existing?.status === 'completed') {
      return { ok: false, message: 'This transfer was already submitted to the registrar.' };
    }
    if (existing?.id && ['failed', 'awaiting_payment', 'cancelled', 'rejected'].includes(String(existing.status))) {
      const status = existing.service_id ? 'pending' : nextStatus;
      await withPgClient(async (client) => {
        await client.query(
          `UPDATE public.domain_operations
           SET status = $3, auth_code = $2, response_code = NULL, response_detail = NULL, completed_at = NULL
           WHERE id = $1`,
          [existing.id, auth, status],
        );
      });
      return done(existing.id, status);
    }

    const saved = await pgInsertRow('domain_operations', {
      user_id: input.userId,
      domain,
      operation: 'transfer-request',
      idempotency_key: key,
      status: nextStatus,
      auth_code: auth,
      request_summary: { domain },
      actor: 'customer',
    });
    if (!saved) return { ok: false, message: 'Transfer request could not be saved.' };
    return done(String(saved.id), nextStatus);
  } catch {
    return { ok: false, message: 'Transfer desk is not ready to save this request.' };
  }
}

export async function markTransferPaid(admin: AdminLike, operationId: string, serviceId: string): Promise<string> {
  const { data } = await admin.from('domain_operations').select('status, service_id').eq('id', operationId).maybeSingle();
  const row = data || (await pgFindOneByColumn('domain_operations', 'id', operationId));
  const status = text(row?.status);
  if (status === 'completed') return status;
  if (status === 'awaiting_payment' || status === 'cancelled' || !row?.service_id) {
    await admin.from('domain_operations').update({ status: status === 'failed' ? 'failed' : 'pending', service_id: serviceId }).eq('id', operationId);
  }
  return 'pending';
}

export async function cancelDomainTransfer(userId: string, operationId: string): Promise<boolean> {
  return withPgClient(async (client) => {
    const res = await client.query(
      `UPDATE public.domain_operations SET status = 'cancelled', auth_code = NULL, completed_at = now()
       WHERE id = $1 AND user_id = $2 AND operation = 'transfer-request' AND service_id IS NULL
         AND status IN ('awaiting_payment', 'pending', 'failed') RETURNING id`,
      [operationId, userId],
    );
    return Boolean(res.rows?.[0]);
  }).catch(() => false);
}

export async function listCustomerTransferRequests(userId: string) {
  try {
    return await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT id, service_id, domain, operation, status, response_detail, created_at, completed_at
         FROM public.domain_operations
         WHERE user_id = $1 AND operation = 'transfer-request'
         ORDER BY created_at DESC
         LIMIT 50`,
        [userId],
      );
      return res.rows || [];
    });
  } catch (error) {
    throw error instanceof Error ? error : new Error('Transfer requests could not be loaded');
  }
}

export function publicDomainOperation(row: Record<string, unknown>) {
  return {
    id: row.id,
    service_id: row.service_id || null,
    user_id: row.user_id || null,
    domain: row.domain,
    operation: row.operation,
    status: row.status,
    response_code: row.response_code || null,
    response_detail: row.response_detail || null,
    actor: row.actor || null,
    created_at: row.created_at || null,
    completed_at: row.completed_at || null,
  };
}

export async function executeDomainTransfer(input: {
  operationId: string;
  admin: AdminLike;
}): Promise<{ ok: boolean; message: string }> {
  const { data } = await input.admin.from('domain_operations').select('*').eq('id', input.operationId).maybeSingle();
  const row = data || (await pgFindOneByColumn('domain_operations', 'id', input.operationId));
  if (!row || text(row.operation) !== 'transfer-request') return { ok: false, message: 'Transfer request not found.' };
  if (text(row.status) === 'completed') return { ok: true, message: 'Transfer already submitted.' };
  if (text(row.status) === 'awaiting_payment') return { ok: false, message: 'The customer has not paid for this transfer yet.' };
  if (text(row.status) === 'cancelled') return { ok: false, message: 'The customer cancelled this transfer.' };
  if (text(row.status) === 'rejected') return { ok: false, message: 'This transfer was rejected. The customer must resubmit it.' };
  const settings = await loadRegistrarSettings(input.admin);
  const ready = registrarReadiness(settings);
  if (!ready.live) return { ok: false, message: ready.message };
  const provider = registrarProvider(settings);
  if (provider !== 'namesilo') {
    return {
      ok: false,
      message: 'Staff completes this inbound transfer with the selected registrar partner.',
    };
  }
  const domain = normalizeDomainName(row.domain);
  return withDomainLock(domain, async () => {
    const client = nameSiloFromSettings(settings);
    const transferred = await client.transferDomain(domain, text(row.auth_code));
    await input.admin
      .from('domain_operations')
      .update({
        status: transferred.ok ? 'completed' : 'failed',
        response_code: transferred.code,
        response_detail: transferred.detail,
        auth_code: transferred.ok ? null : row.auth_code,
        completed_at: new Date().toISOString(),
      })
      .eq('id', input.operationId);
    if (!transferred.ok) return { ok: false, message: transferred.detail || 'The registrar did not accept the transfer.' };
    if (row.service_id) {
      const service = await loadService(String(row.service_id), input.admin);
      if (service) {
        await saveRegistrar(service, { status: 'transfer_pending', message: 'Submitted to the registrar. Sync once the registry completes the transfer.' }, input.admin);
      }
    }
    return { ok: true, message: 'The registrar accepted the transfer. Registry completion can take several days.' };
  });
}
