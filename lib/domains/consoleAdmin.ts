/** Staff handlers for the domain console. Called from /api/admin after RBAC. */

import { ADVANCED_ACTIONS, runAdvancedDomain, type AdvancedAction } from '@/lib/domains/advanced';
import { buildDomainAnalytics } from '@/lib/domains/analytics';
import { listDomainTlds } from '@/lib/domains/catalog';
import { domainApiUsage, findInventory, iso, listInventory, listStaffControls, saveStaffControl, sql, UUID_RE } from '@/lib/domains/consoleStore';
import { publicDomainOperation, recordOperation, runDomainControl, runRegistrarDns, type DomainControlAction } from '@/lib/domains/domainControl';
import { checkDomainHealth } from '@/lib/domains/health';
import { nameSiloFromSettings } from '@/lib/domains/namesilo';
import { analyzePortfolio } from '@/lib/domains/portfolio';
import { resolveRate } from '@/lib/domains/pricing';
import { listAccountPolicies, loadPricingConfig, setDomainAutoRenew } from '@/lib/domains/pricingStore';
import { loadRegistrarSettings, registrarReadiness, registerPaidDomain, renewPaidDomain } from '@/lib/domains/registrarDesk';
import { listSyncRuns, loadSyncSettings, reconcileRegistrar, runDomainSync, saveSyncSettings, type DomainSyncSettings } from '@/lib/domains/sync';

type Result = { status: number; body: Record<string, unknown> };
type Admin = { from: (table: string) => unknown };
const ok = (body: Record<string, unknown>): Result => ({ status: 200, body: { ok: true, ...body } });
const err = (error: string, status = 400): Result => ({ status, body: { error } });
const str = (v: unknown) => (v == null ? '' : String(v).trim());

const OPS_COLUMNS = 'id, service_id, user_id, domain, operation, status, response_code, response_detail, actor, created_at, completed_at';

async function emails(ids: string[]) {
  const unique = Array.from(new Set(ids.filter((id) => UUID_RE.test(id))));
  if (!unique.length) return new Map<string, string>();
  const rows = await sql('SELECT id, email FROM auth.users WHERE id = ANY($1::uuid[])', [unique]).catch(() => []);
  return new Map(rows.map((r) => [String(r.id), String(r.email || '')]));
}

async function overview() {
  const [inventory, config, controls, ops, transfers, settings, syncSettings, runs, api, accounts, renewals, keys, watch] = await Promise.all([
    listInventory(),
    loadPricingConfig(),
    listStaffControls(),
    sql(`SELECT ${OPS_COLUMNS} FROM public.domain_operations WHERE status <> 'started' AND created_at > now() - interval '90 days' ORDER BY created_at DESC LIMIT 3000`),
    sql(`SELECT ${OPS_COLUMNS} FROM public.domain_operations WHERE operation = 'transfer-request' ORDER BY created_at DESC LIMIT 200`),
    loadRegistrarSettings(),
    loadSyncSettings(),
    listSyncRuns(),
    domainApiUsage(),
    listAccountPolicies(),
    sql(`SELECT service_id, auto_renew FROM public.hosting_subscriptions WHERE plan_id LIKE 'domain-%'`).catch(() => []),
    sql(`SELECT id, user_id, name, key_prefix, scopes, created_at, last_used_at, expires_at FROM public.api_keys WHERE key_kind = 'domains' AND is_active = true ORDER BY created_at DESC LIMIT 200`).catch(() => []),
    sql(`SELECT domain, last_status, count(*)::int AS watchers FROM public.domain_watchlist GROUP BY domain, last_status ORDER BY watchers DESC, domain LIMIT 25`).catch(() => []),
  ]);
  const mail = await emails([...inventory.map((d) => d.userId), ...transfers.map((t) => String(t.user_id || '')), ...keys.map((k) => String(k.user_id))]);
  const catalog = new Map(listDomainTlds().map((t) => [t.planId, t]));
  const rates = new Map(config.overrides.map((o) => [o.planId, { o, r: resolveRate(catalog.get(o.planId)!, o, config.policy) }]));
  const renewMap = new Map(renewals.map((r) => [String(r.service_id), r.auto_renew !== false]));

  const domains = inventory.map((d) => {
    const rate = rates.get(d.planId);
    const control = controls.get(d.id);
    return {
      id: d.id, userId: d.userId, email: mail.get(d.userId) || '', domain: d.domain, planId: d.planId, status: d.status,
      lifecycle: d.lifecycle, lifecycleLabel: d.lifecycleLabel, registrarStatus: d.registrar?.status || null,
      message: d.registrar?.message || '', createdAt: d.createdAt, issuedAt: d.issuedAt, renewalDate: d.renewalDate, expires: d.expires,
      locked: d.registrar?.locked ?? null, privacy: d.registrar?.privacy ?? null, privacySupported: rate?.r.privacySupported ?? true,
      nameservers: d.registrar?.nameservers || [], forwardUrl: d.registrar?.forward_url || null, checkedAt: d.registrar?.checked_at || null,
      autoRenew: renewMap.has(d.id) ? renewMap.get(d.id)! : null,
      renewalPaise: rate?.r.renewPaise || 0, costPaise: rate?.o.costRenewPaise || 0,
      frozen: Boolean(control?.frozen), freezeReason: control?.freezeReason || '', staffNote: control?.note || '',
    };
  });

  const customers = new Map<string, { userId: string; email: string; domains: number; renewalPaise: number; attention: number }>();
  for (const d of domains) {
    const c = customers.get(d.userId) || { userId: d.userId, email: d.email, domains: 0, renewalPaise: 0, attention: 0 };
    c.domains += 1;
    c.renewalPaise += d.renewalPaise;
    if (['expired', 'renew_failed', 'expiring_soon', 'pending_registration'].includes(d.lifecycle)) c.attention += 1;
    customers.set(d.userId, c);
  }
  const costed = domains.filter((d) => d.costPaise > 0);

  return {
    domains,
    analytics: buildDomainAnalytics(domains, ops as never),
    portfolio: analyzePortfolio(domains),
    economics: {
      costedDomains: costed.length,
      revenuePaise: costed.reduce((n, d) => n + d.renewalPaise, 0),
      costPaise: costed.reduce((n, d) => n + d.costPaise, 0),
    },
    customers: Array.from(customers.values()).sort((a, b) => b.domains - a.domains).slice(0, 50)
      .map((c) => ({ ...c, policy: accounts.find((a) => a.userId === c.userId)?.label || '' })),
    operations: ops.slice(0, 300).map(publicDomainOperation),
    transfers: transfers.map((t) => ({ ...publicDomainOperation(t), email: mail.get(String(t.user_id)) || '' })),
    registrar: registrarReadiness(settings),
    syncSettings,
    runs,
    api,
    keys: keys.map((k) => ({ id: String(k.id), email: mail.get(String(k.user_id)) || '', name: String(k.name), prefix: String(k.key_prefix), scopes: k.scopes || [], createdAt: iso(k.created_at), lastUsedAt: iso(k.last_used_at), expiresAt: iso(k.expires_at) })),
    watchlist: watch.map((w) => ({ domain: String(w.domain), status: String(w.last_status), watchers: Number(w.watchers) })),
  };
}

const BULK = new Set(['sync', 'lock', 'unlock', 'privacy-on', 'privacy-off', 'nameservers', 'auto-renew-on', 'auto-renew-off', 'register']);

export async function handleDomainConsoleAdmin(action: string, payload: Record<string, unknown>, admin: Admin): Promise<Result> {
  try {
    if (action === 'get-domain-console') return ok(await overview());

    const op = str(payload.op);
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
      const client = nameSiloFromSettings(await loadRegistrarSettings());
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
      return ok({ message: rows[0].service_id ? 'Transfer rejected. Refund or cancel the linked service from the services desk.' : 'Transfer rejected.' });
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
          const done = await setDomainAutoRenew(row.userId, id, bulk === 'auto-renew-on');
          results.push({ serviceId: id, ok: done, message: done ? 'Updated.' : 'No renewal subscription.' });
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

    if (op === 'detail') {
      const ops = await sql(`SELECT ${OPS_COLUMNS} FROM public.domain_operations WHERE service_id = $1 AND status <> 'started' ORDER BY created_at DESC LIMIT 50`, [serviceId]);
      return ok({ operations: ops.map(publicDomainOperation) });
    }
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
      const res = await renewPaidDomain(admin, serviceId, years);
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
