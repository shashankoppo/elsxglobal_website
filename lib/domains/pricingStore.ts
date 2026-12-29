/**
 * Server-side persistence for managed domain pricing and per-user domain state.
 */

import { withPgClient } from '@/lib/db/pgFallback';
import { listDomainTlds, tldForDomain } from '@/lib/domains/catalog';
import {
  DEFAULT_DOMAIN_PREFERENCES,
  normalizePreferences,
  normalizeTags,
  remainingYears,
  type DomainPreferences,
} from '@/lib/domains/portfolio';
import {
  blockedDomainTerm,
  buildPriceBook,
  clampTerm,
  effectiveAccountPolicy,
  defaultRateOverride,
  normalizeAccountPolicy,
  normalizePolicy,
  normalizeRateOverride,
  purchaseBlockReason,
  quoteDomain,
  quoteFloor,
  type DomainAccountPolicy,
  type DomainOperationKind,
  type DomainPriceBook,
  type DomainPricingPolicy,
  type DomainQuote,
  type DomainRateOverride,
} from '@/lib/domains/pricing';

type Row = Record<string, any>; /* pg rows are untyped JSON-backed records */

async function query(sql: string, params: unknown[] = []): Promise<Row[]> {
  return withPgClient(async (client) => (await client.query(sql, params)).rows || []);
}

const DOMAIN_SERVICE_SQL = `(plan_id LIKE 'domain-%' OR lower(coalesce(tier, '')) = 'domain' OR plan_name ILIKE '%Domain Registration')`;
const LIVE_SERVICE_SQL = `coalesce(status, '') NOT IN ('cancelled', 'canceled', 'terminated', 'deleted')`;

export type PricingConfig = { policy: DomainPricingPolicy; overrides: DomainRateOverride[]; available: boolean };

let cache: { at: number; value: Promise<PricingConfig> } | null = null;

async function readConfig(): Promise<PricingConfig> {
  try {
    const [settings, rates] = await withPgClient(async (client) => [
      (await client.query('SELECT policy FROM public.domain_pricing_settings WHERE id = 1')).rows,
      (await client.query('SELECT plan_id, rate FROM public.domain_tld_rates')).rows,
    ]);
    const stored = new Map<string, Row>((rates as Row[]).map((row) => [String(row.plan_id), row.rate || {}]));
    return {
      policy: normalizePolicy(settings[0]?.policy),
      overrides: listDomainTlds().map((tld) => normalizeRateOverride(tld, stored.get(tld.planId))),
      available: true,
    };
  } catch {
    return { policy: normalizePolicy(null), overrides: listDomainTlds().map(defaultRateOverride), available: false };
  }
}

export function loadPricingConfig(fresh = false): Promise<PricingConfig> {
  if (fresh || !cache || Date.now() - cache.at > 20_000) cache = { at: Date.now(), value: readConfig() };
  return cache.value;
}

type Changes = Record<string, [unknown, unknown]>;

export function diffRecords(before: object | null | undefined, after: object): Changes {
  const a = (before || {}) as Record<string, unknown>;
  const out: Changes = {};
  for (const [key, value] of Object.entries(after)) {
    if (JSON.stringify(a[key] ?? null) !== JSON.stringify(value ?? null)) out[key] = [a[key] ?? null, value ?? null];
  }
  return out;
}

async function history(scope: string, summary: string, actor = '', changes: Record<string, unknown> = {}) {
  await query('INSERT INTO public.domain_price_history (scope, summary, actor, changes) VALUES ($1, $2, $3, $4::jsonb)', [
    scope, summary.slice(0, 300), actor.slice(0, 254), JSON.stringify(changes),
  ]).catch(() => query('INSERT INTO public.domain_price_history (scope, summary) VALUES ($1, $2)', [scope, summary.slice(0, 300)]));
}

export async function savePricingPolicy(raw: Partial<DomainPricingPolicy>, actor = '') {
  const before = (await loadPricingConfig(true)).policy;
  const policy = normalizePolicy(raw);
  await query(
    `INSERT INTO public.domain_pricing_settings (id, policy, updated_at) VALUES (1, $1, now())
     ON CONFLICT (id) DO UPDATE SET policy = EXCLUDED.policy, updated_at = now()`,
    [JSON.stringify(policy)],
  );
  cache = null;
  await history('policy', 'Updated global domain pricing rules', actor, diffRecords(before, policy));
  return policy;
}

export async function saveRateOverrides(rows: Array<Partial<DomainRateOverride>>, summary?: string, actor = '') {
  const catalog = new Map(listDomainTlds().map((tld) => [tld.planId, tld]));
  const previous = new Map((await loadPricingConfig(true)).overrides.map((row) => [row.planId, row]));
  const bulk: Record<string, Changes> = {};
  const saved: DomainRateOverride[] = [];
  for (const raw of rows) {
    const tld = catalog.get(String(raw.planId || ''));
    if (!tld) continue;
    const rate = normalizeRateOverride(tld, raw);
    await query(
      `INSERT INTO public.domain_tld_rates (plan_id, rate, updated_at) VALUES ($1, $2, now())
       ON CONFLICT (plan_id) DO UPDATE SET rate = EXCLUDED.rate, updated_at = now()`,
      [tld.planId, JSON.stringify(rate)],
    );
    saved.push(rate);
    const changes = diffRecords(previous.get(tld.planId), rate);
    if (summary) {
      if (Object.keys(changes).length) bulk[tld.tld] = changes;
    } else {
      await history(tld.tld, `${tld.tld}: register ₹${rate.registerPaise / 100}, renew ₹${rate.renewPaise / 100}, transfer ₹${rate.transferPaise / 100}${rate.enabled ? '' : ' (disabled)'}`, actor, changes);
    }
  }
  cache = null;
  if (summary && saved.length) await history('bulk', summary, actor, bulk);
  return saved;
}

export async function resetRateOverride(planId: string, actor = '') {
  const rows = await query('DELETE FROM public.domain_tld_rates WHERE plan_id = $1 RETURNING rate', [planId]);
  cache = null;
  const tld = listDomainTlds().find((row) => row.planId === planId);
  await history(tld?.tld || planId, `Reset ${tld?.tld || planId} to catalog defaults`, actor, tld && rows[0] ? diffRecords(rows[0].rate, defaultRateOverride(tld)) : {});
}

export async function listPriceHistory(limit = 500) {
  return query('SELECT id, scope, summary, actor, changes, created_at FROM public.domain_price_history ORDER BY created_at DESC LIMIT $1', [limit])
    .catch(() => query('SELECT id, scope, summary, created_at FROM public.domain_price_history ORDER BY created_at DESC LIMIT $1', [limit]).catch(() => []));
}

export async function loadAccountPolicy(userId: string): Promise<DomainAccountPolicy> {
  const rows = await query('SELECT policy FROM public.domain_account_policies WHERE user_id = $1', [userId]).catch(() => []);
  return effectiveAccountPolicy(normalizeAccountPolicy(userId, rows[0]?.policy));
}

export async function listAccountPolicies() {
  const rows = await query('SELECT user_id, email, policy, updated_at FROM public.domain_account_policies ORDER BY updated_at DESC LIMIT 200').catch(() => []);
  return rows.map((row) => ({ ...normalizeAccountPolicy(String(row.user_id), row.policy), email: String(row.email || ''), updatedAt: row.updated_at }));
}

export async function saveAccountPolicy(email: string, raw: Partial<DomainAccountPolicy>, actor = '') {
  const address = email.trim().toLowerCase();
  const users = await query('SELECT id, email FROM auth.users WHERE lower(email) = $1 LIMIT 1', [address]);
  if (!users[0]) return null;
  const policy = normalizeAccountPolicy(String(users[0].id), raw);
  const prior = await query('SELECT policy FROM public.domain_account_policies WHERE user_id = $1', [policy.userId]).catch(() => []);
  await query(
    `INSERT INTO public.domain_account_policies (user_id, email, policy, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email, policy = EXCLUDED.policy, updated_at = now()`,
    [policy.userId, address, JSON.stringify(policy)],
  );
  await history('account', `Updated domain policy for ${address}`, actor, diffRecords(normalizeAccountPolicy(policy.userId, prior[0]?.policy), policy));
  return policy;
}

export async function deleteAccountPolicy(userId: string, actor = '') {
  const rows = await query('DELETE FROM public.domain_account_policies WHERE user_id = $1 RETURNING email, policy', [userId]);
  if (rows[0]) await history('account', `Removed domain policy for ${rows[0].email}`, actor, diffRecords(normalizeAccountPolicy(userId, rows[0].policy), normalizeAccountPolicy(userId, null)));
}

export async function countOwnedDomains(userId: string): Promise<number> {
  const rows = await query(
    `SELECT count(*)::int AS n FROM public.hosting_services WHERE user_id = $1 AND ${DOMAIN_SERVICE_SQL} AND ${LIVE_SERVICE_SQL}`,
    [userId],
  ).catch(() => []);
  return Number(rows[0]?.n || 0);
}

export async function loadPriceBook(userId?: string | null, fresh = false): Promise<{ book: DomainPriceBook; config: PricingConfig; account: DomainAccountPolicy | null }> {
  const config = await loadPricingConfig(fresh);
  if (!userId) return { book: buildPriceBook(config), config, account: null };
  const [account, ownedDomains] = await Promise.all([loadAccountPolicy(userId), countOwnedDomains(userId)]);
  return { book: buildPriceBook({ ...config, account, ownedDomains, signedIn: true }), config, account };
}

export function serverQuote(ctx: { book: DomainPriceBook; config: PricingConfig }, planId: string, kind: DomainOperationKind, years: number, expires?: string | null): DomainQuote | null {
  const rate = ctx.book.rates.find((row) => row.planId === planId);
  const override = ctx.config.overrides.find((row) => row.planId === planId);
  if (!rate || !override) return null;
  const left = kind === 'renew' ? remainingYears(expires) : 0;
  const term = clampTerm(rate, kind, years, left);
  return quoteDomain(ctx.book, planId, kind, term, { remainingYears: left, floorPaise: quoteFloor(override, ctx.config.policy, kind, term) });
}

export async function priceDomainCheckout(input: {
  userId: string;
  planId: string;
  domain: string;
  years: number;
  renewalServiceId?: string | null;
  transferId?: string | null;
  callerId?: string;
}): Promise<{ ok: true; quote: DomainQuote; domain: string } | { ok: false; status: number; error: string }> {
  const ctx = await loadPriceBook(input.userId, true);
  if (!ctx.config.available) return { ok: false, status: 503, error: 'Domain pricing is unavailable right now. Try again shortly.' };
  const rate = ctx.book.rates.find((row) => row.planId === input.planId);
  if (!rate) return { ok: false, status: 400, error: 'Unknown domain extension.' };

  let kind: DomainOperationKind = 'register';
  let domain = input.domain;
  let expires: string | null = null;

  if (input.renewalServiceId) {
    const rows = await query(
      'SELECT plan_id, domain, hostname, specs_json, renewal_date, next_renewal_at FROM public.hosting_services WHERE id = $1',
      [input.renewalServiceId],
    ).catch(() => []);
    const service = rows[0];
    const serviceDomain = String(service?.domain || service?.hostname || '').toLowerCase();
    const servicePlan = service?.plan_id || tldForDomain(serviceDomain)?.planId;
    if (!service || servicePlan !== input.planId) return { ok: false, status: 400, error: 'This renewal does not match the domain.' };
    kind = 'renew';
    domain = serviceDomain || domain;
    expires = service.specs_json?.registrar?.expires || (service.renewal_date || service.next_renewal_at ? new Date(service.renewal_date || service.next_renewal_at).toISOString() : null);
  } else if (input.transferId) {
    const rows = await query(
      `SELECT domain, status FROM public.domain_operations WHERE id = $1 AND user_id = ANY($2::uuid[]) AND operation = 'transfer-request'`,
      [input.transferId, [input.userId, input.callerId || input.userId]],
    ).catch(() => []);
    if (!rows[0] || rows[0].status !== 'awaiting_payment') return { ok: false, status: 409, error: 'This transfer is not waiting for payment.' };
    domain = String(rows[0].domain);
    if (tldForDomain(domain)?.planId !== input.planId) return { ok: false, status: 400, error: 'This transfer does not match the extension.' };
    kind = 'transfer';
  }

  const blocked = purchaseBlockReason(ctx.book, rate, kind);
  if (blocked) return { ok: false, status: 409, error: blocked };
  if (kind !== 'renew' && blockedDomainTerm(domain, ctx.config.policy)) {
    return { ok: false, status: 409, error: 'This domain name cannot be purchased here. Contact support.' };
  }
  const quote = serverQuote(ctx, input.planId, kind, input.years, expires);
  if (!quote) return { ok: false, status: 409, error: 'This domain is already registered for the maximum term.' };
  return { ok: true, quote, domain };
}

export async function loadPreferences(userId: string): Promise<DomainPreferences> {
  const rows = await query('SELECT preferences FROM public.domain_user_preferences WHERE user_id = $1', [userId]).catch(() => []);
  return rows[0] ? normalizePreferences(rows[0].preferences) : DEFAULT_DOMAIN_PREFERENCES;
}

export async function savePreferences(userId: string, raw: Partial<DomainPreferences>) {
  const prefs = normalizePreferences(raw);
  await query(
    `INSERT INTO public.domain_user_preferences (user_id, preferences, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (user_id) DO UPDATE SET preferences = EXCLUDED.preferences, updated_at = now()`,
    [userId, JSON.stringify(prefs)],
  );
  return prefs;
}

export async function listWatchlist(userId: string) {
  return query('SELECT id, domain, last_status, checked_at, created_at FROM public.domain_watchlist WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId]).catch(() => []);
}

export async function addWatch(userId: string, domain: string, status: string) {
  const existing = await listWatchlist(userId);
  if (existing.length >= 50 && !existing.some((row) => row.domain === domain)) return false;
  await query(
    `INSERT INTO public.domain_watchlist (user_id, domain, last_status, checked_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (user_id, domain) DO UPDATE SET last_status = EXCLUDED.last_status, checked_at = now()`,
    [userId, domain, status],
  );
  return true;
}

export async function removeWatch(userId: string, domain: string) {
  await query('DELETE FROM public.domain_watchlist WHERE user_id = $1 AND domain = $2', [userId, domain]);
}

export async function listLabels(userId: string) {
  const rows = await query('SELECT service_id, tags, note FROM public.domain_user_labels WHERE user_id = $1', [userId]).catch(() => []);
  return new Map(rows.map((row) => [String(row.service_id), { tags: (row.tags || []) as string[], note: String(row.note || '') }]));
}

async function ownsService(userId: string, serviceId: string) {
  const rows = await query(`SELECT id FROM public.hosting_services WHERE id = $1 AND user_id = $2 AND ${DOMAIN_SERVICE_SQL}`, [serviceId, userId]);
  return Boolean(rows[0]);
}

export async function saveLabel(userId: string, serviceId: string, tags: unknown, note: unknown) {
  if (!(await ownsService(userId, serviceId))) return false;
  await query(
    `INSERT INTO public.domain_user_labels (service_id, user_id, tags, note, updated_at) VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (service_id) DO UPDATE SET tags = EXCLUDED.tags, note = EXCLUDED.note, updated_at = now()`,
    [serviceId, userId, normalizeTags(tags), String(note || '').trim().slice(0, 500)],
  );
  return true;
}

export async function listAutoRenew(userId: string) {
  const rows = await query('SELECT service_id, auto_renew FROM public.hosting_subscriptions WHERE user_id = $1', [userId]).catch(() => []);
  return new Map(rows.map((row) => [String(row.service_id), row.auto_renew !== false]));
}

export async function setDomainAutoRenew(userId: string, serviceId: string, enabled: boolean) {
  if (!(await ownsService(userId, serviceId))) return false;
  const rows = await query(
    `UPDATE public.hosting_subscriptions SET auto_renew = $3, status = $4, updated_at = now()
     WHERE service_id = $1 AND user_id = $2 RETURNING id`,
    [serviceId, userId, enabled, enabled ? 'active' : 'cancel_at_period_end'],
  );
  return Boolean(rows[0]);
}
