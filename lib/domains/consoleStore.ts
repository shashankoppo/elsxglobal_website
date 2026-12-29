/**
 * Persistence for the domain console: inventory, templates, staff controls,
 * and domain-scoped API keys.
 */

import crypto from 'crypto';
import { withPgClient } from '@/lib/db/pgFallback';
import { buildDomainAnalytics, type AnalyticsDomain, type ZoneRecord } from '@/lib/domains/analytics';
import { tldForDomain } from '@/lib/domains/catalog';
import { normalizeRegistrarDnsInput } from '@/lib/domains/domainControl';
import { domainLifecycle, domainLifecycleLabel, type DomainLifecycle } from '@/lib/domains/lifecycle';
import { nameSiloFromSettings, type NameSiloDnsInput } from '@/lib/domains/namesilo';
import { analyzePortfolio, isHostname } from '@/lib/domains/portfolio';
import { listAutoRenew, listLabels, loadPreferences, loadPriceBook, serverQuote } from '@/lib/domains/pricingStore';
import { fetchRegistryRdap } from '@/lib/domains/rdapLookup';
import { loadRegistrarSettings, registrarReadiness, registrarSummary, type RegistrarRecord } from '@/lib/domains/registrarDesk';
import { hashCustomerApiKey, mintCustomerApiKeyMaterial } from '@/lib/portal/customerApiKeys';

export type Row = Record<string, any>; /* pg rows are untyped JSON-backed records */

export async function sql(text: string, params: unknown[] = []): Promise<Row[]> {
  return withPgClient(async (client) => (await client.query(text, params)).rows || []);
}

export const DOMAIN_SQL = `(s.plan_id LIKE 'domain-%' OR lower(coalesce(s.tier, '')) = 'domain' OR s.plan_name ILIKE '%Domain Registration')`;
export const LIVE_SQL = `coalesce(s.status, '') NOT IN ('cancelled', 'canceled', 'terminated', 'deleted')`;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const iso = (v: unknown): string | null => {
  if (!v) return null;
  const d = new Date(v as string);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export type DomainInventoryRow = {
  id: string;
  userId: string;
  domain: string;
  planId: string;
  status: string;
  createdAt: string | null;
  issuedAt: string | null;
  renewalDate: string | null;
  expires: string | null;
  registrar: RegistrarRecord | null;
  lifecycle: DomainLifecycle;
  lifecycleLabel: string;
  raw: Row;
};

export function toInventory(row: Row): DomainInventoryRow {
  const registrar = registrarSummary(row);
  const domain = String(row.domain || row.hostname || '').toLowerCase();
  const lifecycle = domainLifecycle({ registrarStatus: registrar?.status, expires: registrar?.expires });
  const renewalDate = iso(row.renewal_date || row.next_renewal_at);
  return {
    id: String(row.id),
    userId: String(row.user_id || ''),
    domain,
    planId: String(row.plan_id || tldForDomain(domain)?.planId || ''),
    status: String(row.status || ''),
    createdAt: iso(row.created_at),
    issuedAt: iso(row.issued_at || row.created_at),
    renewalDate,
    expires: registrar?.expires || renewalDate,
    registrar,
    lifecycle,
    lifecycleLabel: domainLifecycleLabel(lifecycle),
    raw: row,
  };
}

const COLUMNS = `s.id, s.user_id, s.order_id, s.domain, s.hostname, s.plan_id, s.plan_name, s.tier, s.status, s.setup_status,
  s.specs_json, s.created_at, s.issued_at, s.renewal_date, s.next_renewal_at`;

export async function listInventory(userId?: string, limit = 2000): Promise<DomainInventoryRow[]> {
  const rows = await sql(
    `SELECT ${COLUMNS} FROM public.hosting_services s WHERE ${DOMAIN_SQL} AND ${LIVE_SQL}
     ${userId ? 'AND s.user_id = $2' : ''} ORDER BY s.created_at DESC LIMIT $1`,
    userId ? [limit, userId] : [limit],
  );
  return rows.map(toInventory);
}

export async function findInventory(idOrDomain: string, userId?: string): Promise<DomainInventoryRow | null> {
  const byId = UUID_RE.test(idOrDomain);
  const rows = await sql(
    `SELECT ${COLUMNS} FROM public.hosting_services s WHERE ${DOMAIN_SQL} AND ${LIVE_SQL}
     AND ${byId ? 's.id = $1' : `lower(coalesce(s.domain, s.hostname)) = $1`} ${userId ? 'AND s.user_id = $2' : ''}
     ORDER BY s.created_at DESC LIMIT 1`,
    [byId ? idOrDomain : idOrDomain.toLowerCase(), ...(userId ? [userId] : [])],
  );
  return rows[0] ? toInventory(rows[0]) : null;
}

export async function loadCustomerDomains(userId: string) {
  const [inventory, ctx, labels, renewals, controls, prefs] = await Promise.all([
    listInventory(userId, 500), loadPriceBook(userId), listLabels(userId), listAutoRenew(userId), listStaffControls(userId), loadPreferences(userId),
  ]);
  const domains = inventory.map((row) => {
    const rate = ctx.book.rates.find((r) => r.planId === row.planId);
    const quote = rate ? serverQuote(ctx, row.planId, 'renew', 1, row.expires) : null;
    const control = controls.get(row.id);
    return {
      id: row.id,
      domain: row.domain,
      planId: row.planId,
      status: row.status,
      lifecycle: row.lifecycle,
      lifecycleLabel: row.lifecycleLabel,
      registrarStatus: row.registrar?.status || null,
      createdAt: row.createdAt,
      issuedAt: row.issuedAt,
      expires: row.expires,
      locked: row.registrar?.locked ?? null,
      privacy: row.registrar?.privacy ?? null,
      privacySupported: rate?.privacySupported ?? true,
      nameservers: row.registrar?.nameservers || [],
      forwardUrl: row.registrar?.forward_url || null,
      verificationRequired: Boolean(row.registrar?.verification_required),
      checkedAt: row.registrar?.checked_at || null,
      autoRenew: renewals.has(row.id) ? renewals.get(row.id)! : null,
      renewalPaise: quote?.totalPaise || rate?.renewPaise || 0,
      tags: labels.get(row.id)?.tags || [],
      note: labels.get(row.id)?.note || '',
      frozen: Boolean(control?.frozen),
      freezeReason: control?.frozen ? control.freezeReason : '',
    };
  });
  return { domains, ctx, prefs };
}

export async function customerAnalytics(userId: string) {
  const { domains, prefs } = await loadCustomerDomains(userId);
  const ops = await sql(
    `SELECT operation, status, actor, created_at FROM public.domain_operations
     WHERE user_id = $1 AND status <> 'started' AND created_at > now() - interval '90 days' ORDER BY created_at DESC LIMIT 2000`,
    [userId],
  ).catch(() => []);
  return {
    analytics: buildDomainAnalytics(domains as AnalyticsDomain[], ops as never),
    portfolio: analyzePortfolio(domains, prefs),
  };
}

export type StaffControl = { frozen: boolean; freezeReason: string; note: string };

export async function listStaffControls(userId?: string): Promise<Map<string, StaffControl>> {
  const rows = await sql(
    userId
      ? `SELECT c.* FROM public.domain_staff_controls c JOIN public.hosting_services s ON s.id = c.service_id WHERE s.user_id = $1`
      : 'SELECT * FROM public.domain_staff_controls',
    userId ? [userId] : [],
  ).catch(() => []);
  return new Map(rows.map((r) => [String(r.service_id), { frozen: r.frozen === true, freezeReason: String(r.freeze_reason || ''), note: String(r.note || '') }]));
}

export async function saveStaffControl(serviceId: string, control: StaffControl) {
  await sql(
    `INSERT INTO public.domain_staff_controls (service_id, frozen, freeze_reason, note, updated_at) VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (service_id) DO UPDATE SET frozen = EXCLUDED.frozen, freeze_reason = EXCLUDED.freeze_reason, note = EXCLUDED.note, updated_at = now()`,
    [serviceId, control.frozen, control.freezeReason.slice(0, 200), control.note.slice(0, 1000)],
  );
}

export type DomainTemplate = { id: string; kind: 'dns' | 'nameservers'; name: string; records: ZoneRecord[]; nameservers: string[] };

export async function listTemplates(userId: string): Promise<DomainTemplate[]> {
  const rows = await sql('SELECT id, kind, name, body FROM public.domain_templates WHERE user_id = $1 ORDER BY name LIMIT 50', [userId]).catch(() => []);
  return rows.map((r) => ({ id: String(r.id), kind: r.kind, name: String(r.name), records: r.body?.records || [], nameservers: r.body?.nameservers || [] }));
}

export async function saveTemplate(userId: string, raw: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: string }> {
  const kind = raw.kind === 'nameservers' ? 'nameservers' : 'dns';
  const name = String(raw.name || '').trim().slice(0, 60);
  if (!name) return { ok: false, error: 'Name this template.' };
  const existing = await listTemplates(userId);
  if (existing.length >= 30 && !existing.some((t) => t.kind === kind && t.name === name)) return { ok: false, error: 'You can keep up to 30 templates.' };
  let body: Record<string, unknown>;
  if (kind === 'nameservers') {
    const hosts = (Array.isArray(raw.nameservers) ? raw.nameservers : []).map((h) => String(h || '').trim().toLowerCase()).filter(Boolean);
    if (hosts.length < 2 || hosts.length > 13 || hosts.some((h) => !isHostname(h))) return { ok: false, error: 'Enter between 2 and 13 valid nameservers.' };
    body = { nameservers: hosts };
  } else {
    const list = Array.isArray(raw.records) ? raw.records : [];
    if (!list.length || list.length > 50) return { ok: false, error: 'A DNS template holds between 1 and 50 records.' };
    const records: ZoneRecord[] = [];
    for (const [i, item] of list.entries()) {
      const r = (item || {}) as Partial<NameSiloDnsInput>;
      const value = String(r.value || '');
      const check = normalizeRegistrarDnsInput('template.invalid', { ...r, value: value.split('{domain}').join('template.invalid') });
      if (!check.ok) return { ok: false, error: `Record ${i + 1}: ${check.message}` };
      records.push({ ...check.record, host: check.record.host || '@', value: value.trim(), ttl: check.record.ttl || 7207 });
    }
    body = { records };
  }
  await sql(
    `INSERT INTO public.domain_templates (user_id, kind, name, body) VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, kind, name) DO UPDATE SET body = EXCLUDED.body, updated_at = now()`,
    [userId, kind, name, JSON.stringify(body)],
  );
  return { ok: true };
}

export async function deleteTemplate(userId: string, id: string) {
  if (!UUID_RE.test(id)) return false;
  return Boolean((await sql('DELETE FROM public.domain_templates WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]))[0]);
}

export const DOMAIN_KEY_SCOPES = {
  read: ['domains:read'],
  write: ['domains:read', 'domains:write'],
  transfer: ['domains:read', 'domains:write', 'domains:transfer'],
} as const;
export type DomainKeyLevel = keyof typeof DOMAIN_KEY_SCOPES;

const KEY_FILTER = `key_kind = 'domains' AND is_active = true`;

export async function listDomainKeys(userId: string) {
  const rows = await sql(
    `SELECT k.id, k.name, k.key_prefix, k.scopes, k.created_at, k.last_used_at, k.expires_at,
       (SELECT count(*)::int FROM public.api_key_usage u WHERE u.api_key_id = k.id AND u.created_at > now() - interval '30 days') AS calls
     FROM public.api_keys k WHERE k.user_id = $1 AND k.key_kind = 'domains' AND k.is_active = true ORDER BY k.created_at DESC`,
    [userId],
  ).catch(() => []);
  return rows.map((r) => ({
    id: String(r.id), name: String(r.name), prefix: String(r.key_prefix), scopes: (r.scopes || []) as string[],
    createdAt: iso(r.created_at), lastUsedAt: iso(r.last_used_at), expiresAt: iso(r.expires_at), calls: Number(r.calls || 0),
  }));
}

export async function createDomainKey(userId: string, name: string, level: string, days: number) {
  const scopes = DOMAIN_KEY_SCOPES[level as DomainKeyLevel];
  if (!scopes) return { ok: false as const, error: 'Choose an access level.' };
  const count = await sql(`SELECT count(*)::int AS n FROM public.api_keys WHERE user_id = $1 AND ${KEY_FILTER}`, [userId]);
  if (Number(count[0]?.n) >= 10) return { ok: false as const, error: 'You can keep up to 10 active domain API keys.' };
  const material = mintCustomerApiKeyMaterial();
  const ttl = [0, 30, 90, 365].includes(days) ? days : 90;
  const id = crypto.randomUUID();
  await sql(
    `INSERT INTO public.api_keys (id, user_id, name, key_hash, key_prefix, scopes, is_active, key_kind, expires_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, true, 'domains', $7, now())`,
    [id, userId, name.trim().slice(0, 80) || 'Domain API key', material.hash, material.prefix, [...scopes],
      ttl ? new Date(Date.now() + ttl * 86_400_000).toISOString() : null],
  );
  return { ok: true as const, id, secret: material.raw };
}

export async function revokeDomainKey(userId: string, id: string) {
  if (!UUID_RE.test(id)) return false;
  return Boolean((await sql(`UPDATE public.api_keys SET is_active = false WHERE id = $1 AND user_id = $2 AND key_kind = 'domains' RETURNING id`, [id, userId]))[0]);
}

export async function authenticateDomainKey(raw: string) {
  if (!raw || raw.length > 200) return null;
  const rows = await sql(
    `SELECT id, user_id, scopes FROM public.api_keys WHERE key_hash = $1 AND is_active = true AND (expires_at IS NULL OR expires_at > now())`,
    [hashCustomerApiKey(raw)],
  );
  const row = rows[0];
  return row ? { id: String(row.id), userId: String(row.user_id), scopes: ((row.scopes || []) as string[]).map(String) } : null;
}

export async function logDomainApiCall(key: { id: string; userId: string }, call: { endpoint: string; method: string; status: number; ip: string; ms: number }) {
  await withPgClient(async (client) => {
    await client.query(
      `INSERT INTO public.api_key_usage (api_key_id, user_id, endpoint, method, status_code, ip_address, response_ms) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [key.id, key.userId, call.endpoint.slice(0, 200), call.method, call.status, call.ip.slice(0, 64), call.ms],
    );
    await client.query('UPDATE public.api_keys SET last_used_at = now() WHERE id = $1', [key.id]);
  }).catch(() => undefined);
}

export async function domainApiUsage(userId?: string) {
  const where = `endpoint LIKE '/api/v1/domains%' AND created_at > now() - interval '30 days' ${userId ? 'AND user_id = $1' : ''}`;
  const params = userId ? [userId] : [];
  const [totals, daily, top] = await Promise.all([
    sql(`SELECT count(*)::int AS calls, count(*) FILTER (WHERE status_code >= 400)::int AS errors, coalesce(avg(response_ms), 0)::int AS avg_ms FROM public.api_key_usage WHERE ${where}`, params),
    sql(`SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, count(*)::int AS calls FROM public.api_key_usage WHERE ${where} GROUP BY 1 ORDER BY 1`, params),
    sql(`SELECT method, endpoint, count(*)::int AS calls FROM public.api_key_usage WHERE ${where} GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 8`, params),
  ]).catch(() => [[], [], []] as Row[][]);
  return {
    calls: Number(totals[0]?.calls || 0),
    errors: Number(totals[0]?.errors || 0),
    avgMs: Number(totals[0]?.avg_ms || 0),
    daily: daily.map((r) => ({ day: String(r.day), calls: Number(r.calls) })),
    top: top.map((r) => ({ method: String(r.method), endpoint: String(r.endpoint), calls: Number(r.calls) })),
  };
}

export async function checkDomainStatuses(domains: string[]): Promise<Map<string, string>> {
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
  await Promise.all(domains.slice(0, 50).map(async (domain) => {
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
