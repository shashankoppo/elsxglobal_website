import { CONTACT } from '@/lib/contact';
import { NamecheapClient } from '@/lib/domains/namecheap';
import {
  registrarProvider,
  resellerClubNameservers,
  type RegistrarProvider,
} from '@/lib/domains/registrarSelect';

export type LiveRegistrarResult = {
  ok: boolean;
  provider: RegistrarProvider;
  message: string;
  expires?: string;
  nameservers?: string[];
  pending?: boolean;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function namecheapPhone(raw: string): string {
  const match = raw.trim().match(/^\+(\d{1,3})\s*(.*)$/);
  if (match) return `+${match[1]}.${match[2].replace(/\D/g, '')}`;
  const digits = raw.replace(/\D/g, '');
  return digits ? `+${digits}` : '+91.0000000000';
}

function namecheapContact(settings: Record<string, unknown>) {
  return {
    firstName: text(settings.registrant_first_name) || 'VaultHost',
    lastName: text(settings.registrant_last_name) || 'Operator',
    email: text(settings.registrant_email) || CONTACT.email.support,
    phone: namecheapPhone(text(settings.registrant_phone) || CONTACT.phone.primary),
    address1: text(settings.registrant_address) || CONTACT.company.legal,
    city: text(settings.registrant_city) || 'Bengaluru',
    stateProvince: text(settings.registrant_state) || 'KA',
    postalCode: text(settings.registrant_postal) || '560001',
    country: text(settings.registrant_country) || 'IN',
  };
}

function resellerClubHost(settings: Record<string, unknown>): string {
  const sandbox = settings.resellerclub_sandbox === true || settings.resellerclub_sandbox === 'true';
  return sandbox ? 'https://test.httpapi.com/api' : 'https://httpapi.com/api';
}

function redactResellerClub(message: string, apiKey: string): string {
  if (!apiKey) return message;
  return message.split(apiKey).join('[redacted]');
}

async function resellerClubCall(
  settings: Record<string, unknown>,
  path: string,
  params: Record<string, string | string[]>,
) {
  const resellerId = text(settings.domains_reseller_id) || text(settings.domains_username);
  const apiKey = text(settings.domains_api_key);
  if (!resellerId || !apiKey) {
    return { ok: false as const, message: 'ResellerClub reseller id or API key is not saved.' };
  }
  const query = new URLSearchParams();
  query.set('auth-userid', resellerId);
  query.set('api-key', apiKey);
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) value.forEach((item) => query.append(key, item));
    else query.set(key, value);
  }
  const res = await fetch(`${resellerClubHost(settings)}/${path}?${query.toString()}`, {
    method: 'GET',
    signal: AbortSignal.timeout(12_000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const status = String(data.status || data.actionstatus || '').toLowerCase();
  const failed =
    !res.ok ||
    status === 'error' ||
    status === 'failed' ||
    data.status === 'ERROR' ||
    data.status === 'Failed';
  if (failed) {
    const raw = String(data.message || data.error || `ResellerClub HTTP ${res.status}`);
    return { ok: false as const, message: redactResellerClub(raw, apiKey), data };
  }
  return { ok: true as const, message: 'ResellerClub request succeeded.', data };
}

export type LiveAvailabilityRow = {
  domain: string;
  available: boolean;
  premium: boolean;
  invalid: boolean;
};

function splitDomain(domain: string): { sld: string; tld: string } {
  const parts = domain.split('.').filter(Boolean);
  return { sld: parts[0] || '', tld: parts.slice(1).join('.') };
}

function resellerClubRegisterReady(settings: Record<string, unknown>): string | null {
  if (!text(settings.domains_customer_id)) return 'ResellerClub customer id is not saved.';
  if (
    !text(settings.domains_reg_contact_id) ||
    !text(settings.domains_admin_contact_id) ||
    !text(settings.domains_tech_contact_id) ||
    !text(settings.domains_billing_contact_id)
  ) {
    return 'ResellerClub contact ids are not saved.';
  }
  return null;
}

export async function checkSelectedAvailability(
  settings: Record<string, unknown>,
  domains: string[],
): Promise<{ ok: boolean; data?: LiveAvailabilityRow[]; message: string }> {
  const provider = registrarProvider(settings);
  if (provider === 'namecheap') {
    const client = new NamecheapClient(settings);
    const checked = await client.checkAvailability(domains);
    if (!checked.success || !checked.data) {
      return { ok: false, message: checked.error || 'Namecheap availability could not be confirmed.' };
    }
    return {
      ok: true,
      message: 'Namecheap availability checked.',
      data: checked.data.map((row) => ({
        domain: String(row.domain || '').toLowerCase(),
        available: Boolean(row.available),
        premium: Boolean(row.isPremium),
        invalid: false,
      })),
    };
  }
  if (provider === 'resellerclub') {
    const rows: LiveAvailabilityRow[] = [];
    for (const domain of domains) {
      const { sld, tld } = splitDomain(domain);
      if (!sld || !tld) {
        rows.push({ domain, available: false, premium: false, invalid: true });
        continue;
      }
      const checked = await resellerClubCall(settings, 'domains/available.json', {
        'domain-name': sld,
        tlds: tld,
      });
      if (!checked.ok) return { ok: false, message: checked.message };
      const data = checked.data || {};
      const key = Object.keys(data).find((item) => item.toLowerCase() === domain.toLowerCase()) || domain;
      const entry = data[key] && typeof data[key] === 'object' ? (data[key] as Record<string, unknown>) : data;
      const status = String(entry.status || entry[domain] || '').toLowerCase();
      rows.push({
        domain,
        available: status === 'available',
        premium: status.includes('premium'),
        invalid: status === 'invalid' || status === 'unknown',
      });
    }
    return { ok: true, message: 'ResellerClub availability checked.', data: rows };
  }
  return { ok: false, message: 'NameSilo availability stays on the NameSilo client.' };
}

export async function applySelectedRegistrationPrefs(
  settings: Record<string, unknown>,
  domain: string,
  prefs: { nameservers: string[]; privacy: boolean },
): Promise<void> {
  const provider = registrarProvider(settings);
  if (provider === 'namecheap') {
    const client = new NamecheapClient(settings);
    if (prefs.nameservers.length >= 2) await client.setNameservers(domain, prefs.nameservers);
    if (prefs.privacy) await client.enableWhoisGuard(domain);
    return;
  }
  if (provider === 'resellerclub' && prefs.nameservers.length >= 2) {
    const details = await resellerClubCall(settings, 'domains/details-by-name.json', {
      'domain-name': domain,
      options: 'OrderDetails',
    });
    const orderId = String((details.data || {}).orderid || (details.data || {}).entityid || '');
    if (!details.ok || !orderId) return;
    await resellerClubCall(settings, 'domains/modify-ns.json', {
      'order-id': orderId,
      ns: prefs.nameservers.slice(0, 4),
    });
  }
}

export async function registerSelectedDomain(
  settings: Record<string, unknown>,
  domain: string,
  years: number,
  nameservers: string[] = [],
): Promise<LiveRegistrarResult> {
  const provider = registrarProvider(settings);
  if (provider === 'namecheap') {
    const client = new NamecheapClient(settings);
    const registered = await client.registerDomain(domain, years, namecheapContact(settings));
    if (!registered.success || registered.data?.status === 'Failed') {
      return { ok: false, provider, message: registered.error || 'Namecheap registration did not complete.' };
    }
    return {
      ok: true,
      provider,
      message: 'Registered at Namecheap.',
      expires: registered.data?.expireDate,
    };
  }
  if (provider === 'resellerclub') {
    const missing = resellerClubRegisterReady(settings);
    if (missing) return { ok: false, provider, message: missing };
    const ns = (nameservers.length >= 2 ? nameservers : resellerClubNameservers(settings)).slice(0, 4);
    if (ns.length < 2) {
      return { ok: false, provider, message: 'ResellerClub registration needs at least two nameservers.' };
    }
    const registered = await resellerClubCall(settings, 'domains/register.json', {
      'domain-name': domain,
      years: String(years),
      ns,
      'customer-id': text(settings.domains_customer_id),
      'reg-contact-id': text(settings.domains_reg_contact_id),
      'admin-contact-id': text(settings.domains_admin_contact_id),
      'tech-contact-id': text(settings.domains_tech_contact_id),
      'billing-contact-id': text(settings.domains_billing_contact_id),
      'invoice-option': 'NoInvoice',
    });
    return { ok: registered.ok, provider, message: registered.ok ? 'Registered at ResellerClub.' : registered.message };
  }
  return { ok: false, provider, message: 'NameSilo registration stays on the NameSilo client.' };
}

export async function renewSelectedDomain(
  settings: Record<string, unknown>,
  domain: string,
  years: number,
): Promise<LiveRegistrarResult> {
  const provider = registrarProvider(settings);
  if (provider === 'namecheap') {
    const client = new NamecheapClient(settings);
    const renewed = await client.renewDomain(domain, years);
    return {
      ok: renewed.success,
      provider,
      message: renewed.success ? 'Renewed at Namecheap.' : renewed.error || 'Namecheap renewal did not complete.',
    };
  }
  if (provider === 'resellerclub') {
    const details = await resellerClubCall(settings, 'domains/details-by-name.json', {
      'domain-name': domain,
      options: 'OrderDetails',
    });
    const orderId = String((details.data || {}).orderid || (details.data || {}).entityid || '');
    if (!details.ok || !orderId) {
      return { ok: false, provider, message: details.message || 'ResellerClub has no order id for this domain.' };
    }
    const renewed = await resellerClubCall(settings, 'domains/renew.json', {
      'order-id': orderId,
      years: String(years),
      'exp-date': String((details.data || {}).endtime || ''),
      'invoice-option': 'NoInvoice',
    });
    return { ok: renewed.ok, provider, message: renewed.ok ? 'Renewed at ResellerClub.' : renewed.message };
  }
  return { ok: false, provider, message: 'NameSilo renewal stays on the NameSilo client.' };
}

function resellerClubNameserversFromDetails(data: Record<string, unknown>): string[] {
  const collected: string[] = [];
  for (const key of ['ns1', 'ns2', 'ns3', 'ns4', 'nameserver1', 'nameserver2']) {
    const value = text(data[key]);
    if (value) collected.push(value.toLowerCase());
  }
  if (Array.isArray(data.ns)) {
    for (const item of data.ns) {
      const value = text(item);
      if (value) collected.push(value.toLowerCase());
    }
  }
  return Array.from(new Set(collected));
}

export async function syncSelectedDomain(
  settings: Record<string, unknown>,
  domain: string,
): Promise<LiveRegistrarResult> {
  const provider = registrarProvider(settings);
  if (provider === 'namecheap') {
    const client = new NamecheapClient(settings);
    const info = await client.getDomainInfo(domain);
    if (!info.success || !info.data) {
      return { ok: false, provider, message: info.error || 'Namecheap has no record of this domain.' };
    }
    return {
      ok: true,
      provider,
      message: 'Synced from Namecheap.',
      expires: info.data.expires,
      nameservers: info.data.nameservers,
    };
  }
  if (provider === 'resellerclub') {
    const details = await resellerClubCall(settings, 'domains/details-by-name.json', {
      'domain-name': domain,
      options: 'All',
    });
    if (!details.ok) return { ok: false, provider, message: details.message };
    const data = details.data || {};
    const expires = data.endtime ? new Date(Number(data.endtime) * 1000).toISOString() : undefined;
    return {
      ok: true,
      provider,
      message: 'Synced from ResellerClub.',
      expires,
      nameservers: resellerClubNameserversFromDetails(data),
    };
  }
  return { ok: false, provider, message: 'NameSilo sync stays on the NameSilo client.' };
}

export async function listSelectedDomains(
  settings: Record<string, unknown>,
): Promise<{ ok: boolean; data?: Array<{ domain: string; expires?: string }>; message: string }> {
  const provider = registrarProvider(settings);
  if (provider === 'namecheap') {
    const listed = await new NamecheapClient(settings).listDomains();
    if (!listed.success || !listed.data) {
      return { ok: false, message: listed.error || 'Namecheap inventory could not be loaded.' };
    }
    return {
      ok: true,
      message: 'Namecheap inventory loaded.',
      data: listed.data.map((row) => ({
        domain: String(row.domain || '').toLowerCase(),
        expires: row.expires ? String(row.expires) : undefined,
      })),
    };
  }
  if (provider === 'resellerclub') {
    const listed = await resellerClubCall(settings, 'domains/search.json', {
      'no-of-records': '100',
      'page-no': '1',
    });
    if (!listed.ok) return { ok: false, message: listed.message };
    const data = listed.data || {};
    const rows: Array<{ domain: string; expires?: string }> = [];
    for (const [key, value] of Object.entries(data)) {
      if (!value || typeof value !== 'object') continue;
      const row = value as Record<string, unknown>;
      const domain = text(row['entity.description'] || row.description || key).toLowerCase();
      if (!domain.includes('.')) continue;
      const end = row['orders.endtime'] || row.endtime;
      rows.push({
        domain,
        expires: end ? new Date(Number(end) * 1000).toISOString() : undefined,
      });
    }
    return { ok: true, message: 'ResellerClub inventory loaded.', data: rows };
  }
  return { ok: false, message: 'NameSilo inventory stays on the NameSilo client.' };
}

export async function probeResellerClub(settings: Record<string, unknown>) {
  const started = Date.now();
  const resellerId = text(settings.domains_reseller_id) || text(settings.domains_username);
  const apiKey = text(settings.domains_api_key);
  if (!resellerId || !apiKey) {
    return { ok: false, configured: false, reachable: false, message: 'ResellerClub reseller id or API key is not saved.' };
  }
  try {
    const result = await resellerClubCall(settings, 'billing/reseller-balance.json', {});
    return {
      ok: result.ok,
      configured: true,
      reachable: true,
      latencyMs: Date.now() - started,
      message: result.ok ? 'ResellerClub authenticated.' : result.message,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      reachable: false,
      latencyMs: Date.now() - started,
      message: err instanceof Error ? err.message : 'ResellerClub probe failed.',
    };
  }
}
