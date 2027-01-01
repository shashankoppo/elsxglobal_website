/**
 * Advanced registrar features for one domain: DNSSEC, child nameservers,
 * forwarding, email forwards, bulk DNS, and transfer follow-up.
 */

import { isIP } from 'net';
import {
  customerChangeBlock, loadService, normalizeRegistrarDnsInput, recordOperation,
  registrarPatch, saveRegistrar, withDomainLock,
} from '@/lib/domains/domainControl';
import { recordKey, relativeHost, type ZoneRecord } from '@/lib/domains/analytics';
import { isDomainLabel } from '@/lib/domains/catalog';
import {
  nameSiloFromSettings, normalizeDomainName,
  type NameSiloClient, type NameSiloDnsInput, type NameSiloDsRecord, type NameSiloResult,
} from '@/lib/domains/namesilo';
import { isDomainService, loadRegistrarSettings, registrarReadiness, registrarSummary } from '@/lib/domains/registrarDesk';

export const ADVANCED_READS = ['dnssec-list', 'glue-list', 'email-forward-list', 'transfer-status'] as const;
export const ADVANCED_WRITES = [
  'dnssec-add', 'dnssec-delete', 'glue-save', 'glue-delete', 'forward-set', 'forward-delete',
  'email-forward-save', 'email-forward-delete', 'dns-import', 'dns-bulk-delete',
  'transfer-resend', 'transfer-resubmit', 'transfer-code',
] as const;
export type AdvancedAction = (typeof ADVANCED_READS)[number] | (typeof ADVANCED_WRITES)[number];
export const ADVANCED_ACTIONS = new Set<string>([...ADVANCED_READS, ...ADVANCED_WRITES]);

export type AdvancedResult = { ok: boolean; message: string; data?: unknown };

const str = (v: unknown) => (v == null ? '' : String(v).trim());
const fail = (message: string): AdvancedResult => ({ ok: false, message });

function dsRecord(raw: Record<string, unknown>): NameSiloDsRecord | null {
  const digest = str(raw.digest).replace(/\s+/g, '').toUpperCase();
  const keyTag = Number(raw.keyTag);
  const digestType = Number(raw.digestType);
  const algorithm = Number(raw.algorithm);
  const int = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
  if (!/^[0-9A-F]{40,128}$/.test(digest) || !int(keyTag, 65535) || !int(digestType, 255) || !int(algorithm, 255)) return null;
  return { digest, keyTag, digestType, algorithm };
}

function childHost(domain: string, raw: unknown): string {
  const host = relativeHost(str(raw), domain);
  return isDomainLabel(host) ? host : '';
}

function mailbox(domain: string, raw: unknown): string {
  const local = str(raw).toLowerCase().replace(new RegExp(`@${domain.replace(/\./g, '\\.')}$`), '');
  return /^(\*|[a-z0-9._+-]{1,64})$/.test(local) ? local : '';
}

export function parseForward(raw: Record<string, unknown>): { protocol: string; address: string; method: string; subdomain?: string } | null {
  let url: URL;
  try {
    const value = str(raw.url);
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.') || url.username || url.password) return null;
  const method = str(raw.method) || '301';
  if (method !== '301' && method !== '302') return null;
  const address = `${url.host}${url.pathname === '/' ? '' : url.pathname}${url.search}`;
  if (address.length > 500) return null;
  const subdomain = str(raw.subdomain).toLowerCase();
  if (subdomain && subdomain !== '@' && !isDomainLabel(subdomain)) return null;
  return { protocol: url.protocol.slice(0, -1), address, method, subdomain: subdomain && subdomain !== '@' ? subdomain : undefined };
}

async function readBack(client: NameSiloClient, domain: string, action: string): Promise<unknown> {
  if (action.startsWith('dnssec')) return (await client.listDsRecords(domain)).data;
  if (action.startsWith('glue')) return (await client.listGlue(domain)).data;
  if (action.startsWith('email-forward')) return (await client.listEmailForwards(domain)).data;
  if (action.startsWith('dns-')) return (await client.listDnsRecords(domain)).data;
  if (action.startsWith('transfer')) return (await client.checkTransferStatus(domain)).data;
  return undefined;
}

export async function runAdvancedDomain(input: {
  serviceId: string;
  userId: string;
  action: AdvancedAction;
  payload?: Record<string, unknown>;
  actor?: string;
  ownerIds?: string[];
}): Promise<AdvancedResult> {
  const { action } = input;
  const p = input.payload || {};
  const actor = input.actor || 'customer';
  if (!ADVANCED_ACTIONS.has(action)) return fail('Unknown domain action.');
  const service = await loadService(input.serviceId);
  const ownerId = str(service?.user_id);
  const allowedOwners = input.ownerIds?.length ? input.ownerIds : input.userId ? [input.userId] : [];
  if (!service || !isDomainService(service) || !allowedOwners.includes(ownerId)) return fail('Service not found.');
  const domain = normalizeDomainName(service.domain || service.hostname);
  const settings = await loadRegistrarSettings();
  const ready = registrarReadiness(settings);
  if (!ready.live) return fail('Domain management is unavailable right now. Contact support.');
  if (ready.provider !== 'namesilo') {
    return fail(`${ready.provider} DNS, forwarding, and transfer actions are completed at the registrar. VaultHost is a reseller, not an ICANN registrar.`);
  }
  const summary = registrarSummary(service);
  const isTransfer = action.startsWith('transfer-');
  if (isTransfer ? summary?.status !== 'transfer_pending' : summary?.status !== 'registered') {
    return fail(isTransfer ? 'This domain has no transfer in progress.' : 'Sync this domain before changing its settings.');
  }
  const client = nameSiloFromSettings(settings);

  if ((ADVANCED_READS as readonly string[]).includes(action)) {
    const result: NameSiloResult<unknown> =
      action === 'dnssec-list' ? await client.listDsRecords(domain)
        : action === 'glue-list' ? await client.listGlue(domain)
          : action === 'email-forward-list' ? await client.listEmailForwards(domain)
            : await client.checkTransferStatus(domain);
    return result.ok ? { ok: true, message: 'Loaded.', data: result.data } : fail(result.detail || 'Could not load this from the registrar.');
  }

  if (actor !== 'staff') {
    const area = action.startsWith('dns-') || action.startsWith('forward') || action.startsWith('email-forward') ? 'dns' : 'settings';
    const blocked = await customerChangeBlock(service, input.userId, area);
    if (blocked) return fail(blocked);
  }

  let run: () => Promise<NameSiloResult<unknown>>;
  let detail: Record<string, unknown> = {};
  let message = 'Saved.';
  let extra: unknown;

  switch (action) {
    case 'dnssec-add':
    case 'dnssec-delete': {
      const record = dsRecord(p);
      if (!record) return fail('Enter a valid key tag, algorithm, digest type, and hexadecimal digest.');
      detail = { keyTag: record.keyTag, algorithm: record.algorithm };
      run = () => client.changeDsRecord(domain, record, action === 'dnssec-delete');
      message = action === 'dnssec-add' ? 'DNSSEC record added.' : 'DNSSEC record removed.';
      break;
    }
    case 'glue-save': {
      const host = childHost(domain, p.host);
      const ips = (Array.isArray(p.ips) ? p.ips : str(p.ips).split(/[\s,]+/)).map(str).filter(Boolean);
      const current = p.currentHost ? childHost(domain, p.currentHost) : '';
      if (!host || (p.currentHost && !current)) return fail('Enter a single label such as ns1.');
      if (!ips.length || ips.length > 13 || ips.some((ip) => !isIP(ip))) return fail('Enter between 1 and 13 valid IP addresses.');
      detail = { host, ips };
      run = () => client.saveGlue(domain, { host, ips }, current || undefined);
      message = 'Child nameserver saved.';
      break;
    }
    case 'glue-delete': {
      const host = childHost(domain, p.host);
      if (!host) return fail('Choose a child nameserver.');
      detail = { host };
      run = () => client.deleteGlue(domain, host);
      message = 'Child nameserver removed.';
      break;
    }
    case 'forward-set': {
      const forward = parseForward(p);
      if (!forward) return fail('Enter a valid web address to forward to.');
      if (forward.address.split('/')[0].replace(/^www\./, '') === domain) return fail('A domain cannot forward to itself.');
      detail = forward;
      run = () => client.setForward(domain, forward);
      message = 'URL forwarding saved.';
      break;
    }
    case 'forward-delete': {
      const sub = childHost(domain, p.subdomain);
      if (!sub) return fail('Enter the subdomain forward to remove.');
      detail = { subdomain: sub };
      run = () => client.deleteSubdomainForward(domain, sub);
      message = 'Subdomain forwarding removed.';
      break;
    }
    case 'email-forward-save': {
      const email = mailbox(domain, p.email);
      const to = (Array.isArray(p.forwardsTo) ? p.forwardsTo : str(p.forwardsTo).split(/[\s,]+/)).map((v) => str(v).toLowerCase()).filter(Boolean);
      if (!email) return fail('Enter the mailbox name, or * for catch-all.');
      if (!to.length || to.length > 5 || to.some((v) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) return fail('Enter between 1 and 5 valid destination addresses.');
      detail = { email, count: to.length };
      run = () => client.saveEmailForward(domain, email, to);
      message = 'Email forward saved.';
      break;
    }
    case 'email-forward-delete': {
      const email = mailbox(domain, p.email);
      if (!email) return fail('Choose an email forward.');
      detail = { email };
      run = () => client.deleteEmailForward(domain, email);
      message = 'Email forward removed.';
      break;
    }
    case 'dns-import': {
      const list = Array.isArray(p.records) ? p.records.slice(0, 51) : [];
      if (!list.length || list.length > 50) return fail('Import between 1 and 50 records at a time.');
      const parsed: NameSiloDnsInput[] = [];
      for (const [i, raw] of list.entries()) {
        const one = normalizeRegistrarDnsInput(domain, (raw || {}) as Record<string, unknown>);
        if (!one.ok) return fail(`Record ${i + 1}: ${one.message}`);
        parsed.push(one.record);
      }
      detail = { count: parsed.length };
      run = async () => {
        const existing = await client.listDnsRecords(domain);
        if (!existing.ok) return existing;
        const seen = new Set((existing.data || []).map((r) => recordKey(domain, r)));
        let added = 0;
        let skipped = 0;
        const errors: string[] = [];
        for (const record of parsed) {
          const key = recordKey(domain, record as ZoneRecord);
          if (seen.has(key)) { skipped += 1; continue; }
          const saved = await client.saveDnsRecord(domain, record);
          if (saved.ok) { added += 1; seen.add(key); } else errors.push(`${record.type} ${record.host || '@'}: ${saved.detail}`);
        }
        extra = { added, skipped, errors };
        message = `${added} added, ${skipped} already present${errors.length ? `, ${errors.length} failed` : ''}.`;
        return { ok: added > 0 || errors.length === 0, code: '300', detail: errors[0] || message, pending: false };
      };
      break;
    }
    case 'dns-bulk-delete': {
      const ids = Array.isArray(p.recordIds) ? Array.from(new Set(p.recordIds.map(str))) : [];
      if (!ids.length || ids.length > 50 || ids.some((id) => !/^[a-z0-9]{1,64}$/i.test(id))) return fail('Select between 1 and 50 records.');
      detail = { count: ids.length };
      run = async () => {
        let removed = 0;
        let last = '';
        for (const id of ids) {
          const res = await client.deleteDnsRecord(domain, id);
          if (res.ok) removed += 1; else last = res.detail;
        }
        message = `${removed} of ${ids.length} records deleted.`;
        return { ok: removed > 0, code: '300', detail: last || message, pending: false };
      };
      break;
    }
    case 'transfer-resend':
      run = () => client.resendTransferEmail(domain);
      message = 'Transfer approval email resent.';
      break;
    case 'transfer-resubmit':
      run = () => client.resubmitTransfer(domain);
      message = 'Transfer resubmitted to the registry.';
      break;
    case 'transfer-code': {
      const code = str(p.authCode);
      if (code.length < 6 || code.length > 128) return fail('Enter the new authorization code.');
      run = () => client.updateTransferCode(domain, code);
      message = 'Transfer code updated.';
      break;
    }
    default:
      return fail('Unknown domain action.');
  }

  return withDomainLock(domain, async () => {
    const result = await run();
    await recordOperation({
      service_id: input.serviceId,
      user_id: input.userId,
      domain,
      operation: action,
      idempotency_key: `${action}:${domain}:${input.serviceId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
      status: result.ok ? 'completed' : 'failed',
      request_summary: detail,
      response_code: result.code,
      response_detail: result.ok ? message : result.detail,
      actor,
      completed_at: new Date().toISOString(),
    });
    if (!result.ok) return fail(result.detail || 'The registrar did not complete that change.');
    if (action.startsWith('forward')) {
      const info = await client.getDomainInfo(domain);
      if (info.ok && info.data) await saveRegistrar(service, registrarPatch(info.data, client.environment, message));
    }
    const data = await readBack(client, domain, action);
    return { ok: true, message, data: extra ? { ...(extra as object), records: data } : data };
  });
}
