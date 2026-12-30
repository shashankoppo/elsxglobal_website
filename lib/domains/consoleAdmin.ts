/** Staff handlers for the domain console. Called from /api/admin after RBAC. */

import { ADVANCED_ACTIONS, runAdvancedDomain, type AdvancedAction } from '@/lib/domains/advanced';
import { buildDomainAnalytics } from '@/lib/domains/analytics';
import { listDomainTlds } from '@/lib/domains/catalog';
import {
  customerBooks, domainDetail, loadDomainOrders, manageConsole, manageDomain, OPS_COLUMNS, remindCustomer,
  renewalFor, setAutoRenew, setFrozen, staffOperation, toSales,
} from '@/lib/domains/consoleManage';
import { DOMAIN_SQL, domainApiUsage, findInventory, iso, listInventory, listStaffControls, saveStaffControl, sql, UUID_RE } from '@/lib/domains/consoleStore';
import { extensionEconomics, sumSales, type DomainSale } from '@/lib/domains/economics';
import { recordOperation, runDomainControl, runRegistrarDns, type DomainControlAction } from '@/lib/domains/domainControl';
import { checkDomainHealth } from '@/lib/domains/health';
import { nameSiloFromSettings } from '@/lib/domains/namesilo';
import { analyzePortfolio } from '@/lib/domains/portfolio';
import { resolveRate } from '@/lib/domains/pricing';
import { listAccountPolicies, loadPricingConfig } from '@/lib/domains/pricingStore';
import { loadRegistrarSettings, registrarReadiness, registerPaidDomain, renewPaidDomain } from '@/lib/domains/registrarDesk';
import { listSyncRuns, loadSyncSettings, reconcileRegistrar, runDomainSync, saveSyncSettings, type DomainSyncSettings } from '@/lib/domains/sync';

type Result = { status: number; body: Record<string, unknown> };
type Admin = { from: (table: string) => unknown };
const ok = (body: Record<string, unknown>): Result => ({ status: 200, body: { ok: true, ...body } });
const err = (error: string, status = 400): Result => ({ status, body: { error } });
const str = (v: unknown) => (v == null ? '' : String(v).trim());


async function emails(ids: string[]) {
  const unique = Array.from(new Set(ids.filter((id) => UUID_RE.test(id))));
  if (!unique.length) return new Map<string, string>();
  const rows = await sql('SELECT id, email FROM auth.users WHERE id = ANY($1::uuid[])', [unique]).catch(() => []);
  return new Map(rows.map((r) => [String(r.id), String(r.email || '')]));
}

async function overview() {
  const [inventory, config, controls, ops, transfers, settings, syncSettings, runs, api, accounts, renewals, keys, watch, orders, labels] = await Promise.all([
    listInventory(undefined, 5000),
    loadPricingConfig(),
    listStaffControls(),
    sql(`SELECT ${OPS_COLUMNS} FROM public.domain_operations d WHERE d.status <> 'started' AND d.created_at > now() - interval '90 days' ORDER BY d.created_at DESC LIMIT 3000`),
    sql(`SELECT ${OPS_COLUMNS} FROM public.domain_operations d WHERE d.operation = 'transfer-request' ORDER BY d.created_at DESC LIMIT 500`),
    loadRegistrarSettings(),
    loadSyncSettings(),
    listSyncRuns(100),
    domainApiUsage(),
    listAccountPolicies(),
    sql(`SELECT h.service_id, h.auto_renew, h.status FROM public.hosting_subscriptions h JOIN public.hosting_services s ON s.id = h.service_id WHERE ${DOMAIN_SQL}`).catch(() => []),
    sql(`SELECT k.id, k.user_id, k.name, k.key_prefix, k.scopes, k.created_at, k.last_used_at, k.expires_at,
           (SELECT count(*)::int FROM public.api_key_usage a WHERE a.api_key_id = k.id AND a.created_at > now() - interval '30 days') AS calls
         FROM public.api_keys k WHERE k.key_kind = 'domains' AND k.is_active = true ORDER BY k.created_at DESC LIMIT 500`).catch(() => []),
    sql(`SELECT domain, last_status, count(*)::int AS watchers FROM public.domain_watchlist GROUP BY domain, last_status ORDER BY watchers DESC, domain LIMIT 100`).catch(() => []),
    loadDomainOrders(),
    sql('SELECT service_id, tags FROM public.domain_user_labels').catch(() => []),
  ]);
  const mail = await emails([...inventory.map((d) => d.userId), ...transfers.map((t) => String(t.user_id || '')), ...keys.map((k) => String(k.user_id)), ...ops.slice(0, 100).map((o) => String(o.user_id || ''))]);
  const catalog = new Map(listDomainTlds().map((t) => [t.planId, t]));
  const rates = new Map(config.overrides.map((o) => [o.planId, { o, r: resolveRate(catalog.get(o.planId)!, o, config.policy) }]));
  const renewMap = new Map(renewals.map((r) => [String(r.service_id), r.auto_renew !== false]));
  const tagMap = new Map(labels.map((l) => [String(l.service_id), (l.tags || []) as string[]]));
  const bookFor = customerBooks(config, accounts, inventory);
  const byOrder = new Map(inventory.filter((d) => d.raw.order_id).map((d) => [String(d.raw.order_id), d.id]));
  const sales = toSales(orders, config, byOrder);
  const salesByService = new Map<string, DomainSale[]>();
  for (const s of sales) if (s.serviceId) salesByService.set(s.serviceId, [...(salesByService.get(s.serviceId) || []), s]);

  const domains = inventory.map((d) => {
    const rate = rates.get(d.planId);
    const control = controls.get(d.id);
    const renewal = renewalFor(bookFor(d.userId), d.planId);
    const mine = salesByService.get(d.id) || [];
    const ledger = sumSales(mine);
    const last = mine.find((s) => s.paid);
    return {
      tld: rate?.r.tld || '',
      category: rate?.r.category || '',
      listRenewalPaise: rate?.r.renewPaise || 0,
      discountBps: renewal?.discountBps || 0,
      discountReasons: renewal?.reasons || [],
      paidPaise: ledger.netPaise,
      paidCostPaise: ledger.costPaise,
      paidProfitPaise: ledger.profitPaise,
      paidOrders: ledger.orders,
      lastPaidPaise: last?.netPaise || 0,
      lastPaidYears: last?.years || 0,
      lastPaidAt: last?.createdAt || null,
      lastKind: last?.kind || '',
      tags: tagMap.get(d.id) || [],
      registeredAt: d.registrar?.created || null,
      provider: d.registrar?.provider || '',
      environment: d.registrar?.environment || '',
      verificationRequired: Boolean(d.registrar?.verification_required),
      id: d.id, userId: d.userId, email: mail.get(d.userId) || '', domain: d.domain, planId: d.planId, status: d.status,
      lifecycle: d.lifecycle, lifecycleLabel: d.lifecycleLabel, registrarStatus: d.registrar?.status || null,
      message: d.registrar?.message || '', createdAt: d.createdAt, issuedAt: d.issuedAt, renewalDate: d.renewalDate, expires: d.expires,
      locked: d.registrar?.locked ?? null, privacy: d.registrar?.privacy ?? null, privacySupported: rate?.r.privacySupported ?? true,
      nameservers: d.registrar?.nameservers || [], forwardUrl: d.registrar?.forward_url || null, checkedAt: d.registrar?.checked_at || null,
      autoRenew: renewMap.has(d.id) ? renewMap.get(d.id)! : null,
      renewalPaise: renewal?.paise || rate?.r.renewPaise || 0, costPaise: rate?.o.costRenewPaise || 0,
      frozen: Boolean(control?.frozen), freezeReason: control?.freezeReason || '', staffNote: control?.note || '',
    };
  });

  const customers = new Map<string, { userId: string; email: string; domains: number; renewalPaise: number; costPaise: number; paidPaise: number; attention: number; frozen: number; nextExpiry: string | null; since: string | null }>();
  for (const d of domains) {
    const c = customers.get(d.userId) || { userId: d.userId, email: d.email, domains: 0, renewalPaise: 0, costPaise: 0, paidPaise: 0, attention: 0, frozen: 0, nextExpiry: null, since: null };
    c.domains += 1;
    c.renewalPaise += d.renewalPaise;
    c.costPaise += d.costPaise;
    c.paidPaise += d.paidPaise;
    if (d.frozen) c.frozen += 1;
    const exp = iso(d.expires);
    if (exp && (!c.nextExpiry || exp < c.nextExpiry)) c.nextExpiry = exp;
    if (d.createdAt && (!c.since || d.createdAt < c.since)) c.since = d.createdAt;
    if (['expired', 'renew_failed', 'expiring_soon', 'pending_registration'].includes(d.lifecycle)) c.attention += 1;
    customers.set(d.userId, c);
  }
  const costed = domains.filter((d) => d.costPaise > 0);
  const extensions = config.overrides.map((o) => {
    const e = extensionEconomics(catalog.get(o.planId)!, o, config.policy);
    const held = domains.filter((d) => d.planId === o.planId);
    return {
      ...e,
      held: held.length,
      bookRenewalPaise: held.reduce((n, d) => n + d.renewalPaise, 0),
      bookCostPaise: held.reduce((n, d) => n + d.costPaise, 0),
      sales: sumSales(sales.filter((s) => s.planId === o.planId)),
    };
  });

  return {
    domains,
    analytics: buildDomainAnalytics(domains, ops as never),
    portfolio: analyzePortfolio(domains),
    economics: {
      costedDomains: costed.length,
      revenuePaise: costed.reduce((n, d) => n + d.renewalPaise, 0),
      costPaise: costed.reduce((n, d) => n + d.costPaise, 0),
      renewalBookPaise: domains.reduce((n, d) => n + d.renewalPaise, 0),
      sales: sumSales(sales),
    },
    extensions,
    sales,
    pricingPolicy: config.policy,
    customers: Array.from(customers.values()).sort((a, b) => b.domains - a.domains).map((c) => {
      const policy = accounts.find((a) => a.userId === c.userId);
      return { ...c, policy: policy?.label || (policy ? 'Custom' : ''), discountBps: policy?.discountBps || 0, restricted: Boolean(policy && (policy.purchaseBlocked || policy.changesBlocked || policy.dnsBlocked || policy.apiBlocked || policy.transferOutBlocked)) };
    }),
    operations: ops.slice(0, 100).map((o) => staffOperation({ ...o, email: mail.get(String(o.user_id)) })),
    transfers: transfers.map((t) => ({ ...staffOperation(t), email: mail.get(String(t.user_id)) || '' })),
    registrar: registrarReadiness(settings),
    syncSettings,
    runs,
    api,
    keys: keys.map((k) => ({ id: String(k.id), email: mail.get(String(k.user_id)) || '', name: String(k.name), prefix: String(k.key_prefix), scopes: k.scopes || [], createdAt: iso(k.created_at), lastUsedAt: iso(k.last_used_at), expiresAt: iso(k.expires_at), calls: Number(k.calls || 0) })),
    watchlist: watch.map((w) => ({ domain: String(w.domain), status: String(w.last_status), watchers: Number(w.watchers) })),
  };
}

const BULK = new Set(['sync', 'lock', 'unlock', 'privacy-on', 'privacy-off', 'nameservers', 'auto-renew-on', 'auto-renew-off', 'register', 'remind', 'freeze', 'unfreeze']);

export async function handleDomainConsoleAdmin(action: string, payload: Record<string, unknown>, admin: Admin): Promise<Result> {
  try {
    if (action === 'get-domain-console') return ok(await overview());

    const op = str(payload.op);
    const managed = await manageConsole(op, payload);
    if (managed) return managed;
    if (op === 'sync-run') {
      const res = await runDomainSync('staff', { force: payload.force === true });
      return res.ok ? ok(res) : err(res.message, 409);
    }
    if (op === 'sync-settings') {
      const settings = await saveSyncSettings((payload.settings || {}) as Partial<DomainSyncSettings>);
      return ok({ message: 'Sync settings saved.', settings });
    }
    if (op === 'reconcile') {
      const res = await reconcileRegistrar();
      return res.ok ? ok(res) : err(res.message, 409);
    }
    if (op === 'balance') {
      const settings = await loadRegistrarSettings();
      const ready = registrarReadiness(settings);
      if (ready.provider !== 'namesilo') {
        const { probeRegistrar } = await import('@/lib/domains/registrarDesk');
        const probed = await probeRegistrar(settings, ready.provider);
        return probed.ok ? ok({ balance: probed.message, environment: ready.sandbox ? 'sandbox' : 'live' }) : err(probed.message, 409);
      }
      const client = nameSiloFromSettings(settings);
      const res = await client.getAccountBalance();
      return res.ok && res.data ? ok({ balance: res.data.balance, environment: res.data.environment }) : err(res.detail, 409);
    }
    if (op === 'revoke-key') {
      const id = str(payload.keyId);
      const rows = UUID_RE.test(id) ? await sql(`UPDATE public.api_keys SET is_active = false WHERE id = $1 AND key_kind = 'domains' RETURNING id`, [id]) : [];
      return rows[0] ? ok({ message: 'API key revoked.' }) : err('API key not found.', 404);
    }
    if (op === 'reject-transfer') {
      const id = str(payload.operationId);
      const reason = str(payload.reason).slice(0, 300);
      if (!UUID_RE.test(id) || !reason) return err('Enter a reason for rejecting this transfer.');
      const rows = await sql(
        `UPDATE public.domain_operations SET status = 'rejected', auth_code = NULL, response_detail = $2, completed_at = now()
         WHERE id = $1 AND operation = 'transfer-request' AND status IN ('pending', 'failed', 'awaiting_payment') RETURNING user_id, domain, service_id`,
        [id, reason],
      );
      if (!rows[0]) return err('This transfer can no longer be rejected.', 409);
      const { notifyUser } = await import('@/lib/notifications/notify');
      if (rows[0].user_id) await notifyUser({ userId: String(rows[0].user_id), type: 'system', severity: 'warn', title: `Transfer of ${rows[0].domain} was rejected`, message: reason, href: '/portal/domains/?view=transfers', relatedType: 'domain' });
      return ok({
        message: rows[0].service_id
          ? 'Transfer rejected. Open the linked service on the services desk to refund or cancel it.'
          : 'Transfer rejected.',
        serviceId: rows[0].service_id || null,
      });
    }
    if (op === 'bulk') {
      const bulk = str(payload.operation);
      const ids = Array.isArray(payload.serviceIds) ? Array.from(new Set(payload.serviceIds.map(str))).filter((id) => UUID_RE.test(id)) : [];
      if (!BULK.has(bulk)) return err('Unknown bulk action.');
      if (!ids.length || ids.length > 25) return err('Select between 1 and 25 domains.');
      const nameservers = Array.isArray(payload.nameservers) ? payload.nameservers.map(str) : [];
      const results: Array<{ serviceId: string; ok: boolean; message: string }> = [];
      for (const id of ids) {
        const row = await findInventory(id);
        if (!row) { results.push({ serviceId: id, ok: false, message: 'Not found.' }); continue; }
        if (bulk.startsWith('auto-renew')) {
          const done = await setAutoRenew(row, bulk === 'auto-renew-on');
          results.push({ serviceId: id, ok: done, message: done ? 'Updated.' : 'Renewal billing could not be updated.' });
        } else if (bulk === 'remind') {
          results.push({ serviceId: id, ...(await remindCustomer(row)) });
        } else if (bulk === 'freeze' || bulk === 'unfreeze') {
          results.push({ serviceId: id, ...(await setFrozen(row, bulk === 'freeze', str(payload.reason).slice(0, 200))) });
        } else if (bulk === 'register') {
          if (!['failed', 'staff', 'pending'].includes(row.registrar?.status || 'staff')) { results.push({ serviceId: id, ok: false, message: 'Not waiting for registration.' }); continue; }
          results.push({ serviceId: id, ...(await registerPaidDomain(admin, id)) });
        } else {
          const res = await runDomainControl({ serviceId: id, action: bulk as DomainControlAction, nameservers, actor: 'staff', admin });
          results.push({ serviceId: id, ok: res.ok, message: res.message });
        }
      }
      return ok({ message: `${results.filter((r) => r.ok).length} of ${results.length} domains updated.`, results });
    }

    const serviceId = str(payload.serviceId);
    const row = UUID_RE.test(serviceId) ? await findInventory(serviceId) : null;
    if (!row) return err('Domain service not found.', 404);

    if (op === 'detail') return ok(await domainDetail(row));
    const single = await manageDomain(op, payload, row);
    if (single) return single;
    if (op === 'health') return ok({ health: await checkDomainHealth(row.domain, row.registrar?.nameservers) });
    if (op === 'staff-control') {
      const prev = (await listStaffControls(row.userId)).get(serviceId);
      const next = { frozen: payload.frozen === true, freezeReason: str(payload.freezeReason), note: str(payload.note) };
      if (next.frozen && !next.freezeReason) return err('Enter a reason the customer will see.');
      await saveStaffControl(serviceId, next);
      if (Boolean(prev?.frozen) !== next.frozen) {
        await recordOperation({
          service_id: serviceId, user_id: row.userId, domain: row.domain, operation: next.frozen ? 'staff-freeze' : 'staff-unfreeze',
          idempotency_key: `staff-freeze:${serviceId}:${Date.now()}`, status: 'completed', response_detail: next.freezeReason || null,
          actor: 'staff', completed_at: new Date().toISOString(),
        });
      }
      return ok({ message: 'Staff controls saved.' });
    }
    if (op === 'retry-renewal') {
      if (row.registrar?.status !== 'renew_failed') return err('Only failed renewals can be retried.', 409);
      const years = Math.min(10, Math.max(1, Math.trunc(Number(payload.years)) || 1));
      const res = await renewPaidDomain(admin, serviceId, years, true);
      await recordOperation({
        service_id: serviceId, user_id: row.userId, domain: row.domain, operation: 'renew', idempotency_key: `staff-renew:${serviceId}:${Date.now()}`,
        status: res.ok ? 'completed' : 'failed', request_summary: { years }, response_detail: res.message, actor: 'staff', completed_at: new Date().toISOString(),
      });
      return res.ok ? ok({ message: res.message }) : err(res.message, 409);
    }
    if (['dns-list', 'dns-add', 'dns-update', 'dns-delete'].includes(op)) {
      const res = await runRegistrarDns({
        serviceId, userId: row.userId, action: op as 'dns-list', recordId: str(payload.recordId),
        record: (payload.record || {}) as Record<string, unknown>, actor: 'staff',
      });
      return res.ok ? ok({ message: res.message, records: res.records ?? null }) : err(res.message, 409);
    }
    if (ADVANCED_ACTIONS.has(op)) {
      const res = await runAdvancedDomain({ serviceId, userId: row.userId, action: op as AdvancedAction, payload: (payload.data || {}) as Record<string, unknown>, actor: 'staff' });
      return res.ok ? ok({ message: res.message, data: res.data ?? null }) : err(res.message, 409);
    }
    return err('Unknown domain console action.');
  } catch (error) {
    console.error('[domain-console-admin]', error instanceof Error ? error.message : error);
    return err('The domain console could not complete that request. Check that migrations have run.', 503);
  }
}
