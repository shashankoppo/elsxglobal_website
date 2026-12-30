/** Staff domain management: sales ledger, log search, and lifecycle controls. */
import { withPgClient } from '@/lib/db/pgFallback';
import { cleanDomainInput, daysUntil, expandDomainSearch, listDomainTlds, tldForDomain } from '@/lib/domains/catalog';
import {
  checkDomainStatuses, findInventory, iso, listStaffControls, saveStaffControl, sql, UUID_RE,
  type DomainInventoryRow, type Row,
} from '@/lib/domains/consoleStore';
import { activateDomainService, publicDomainOperation, recordOperation, registrarPatch, saveRegistrar, withDomainLock } from '@/lib/domains/domainControl';
import { domainSale, extensionEconomics, termCost, type DomainSale } from '@/lib/domains/economics';
import { isRegistrableDomain, nameSiloFromSettings } from '@/lib/domains/namesilo';
import { isHostname } from '@/lib/domains/portfolio';
import { buildPriceBook, effectiveAccountPolicy, type DomainAccountPolicy, type DomainOperationKind } from '@/lib/domains/pricing';
import { loadPriceBook, loadPricingConfig, serverQuote, setDomainAutoRenew, type PricingConfig } from '@/lib/domains/pricingStore';
import { loadRegistrarSettings, registrarReadiness } from '@/lib/domains/registrarDesk';
import { getPlan } from '@/lib/platform/plan-registry';

type Result = { status: number; body: Record<string, unknown> };
const ok = (body: Record<string, unknown>): Result => ({ status: 200, body: { ok: true, ...body } });
const err = (error: string, status = 400): Result => ({ status, body: { error } });
const str = (v: unknown, max = 300) => (v == null ? '' : String(v).trim().slice(0, max));
const like = (v: string) => `%${v.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const DOMAIN_ORDER_SQL = `(o.plan_id LIKE 'domain-%' OR lower(coalesce(o.plan_tier, '')) = 'domain' OR o.plan_name ILIKE '%Domain Registration')`;
const ORDER_COLUMNS = `o.id, o.user_id, o.plan_id, o.plan_name, o.domain, o.status, o.payment_status, o.subtotal, o.discount_amount,
  o.tax_amount, o.total, o.term_months, o.renewal_service_id, o.notes, o.created_at, o.payment_method, COALESCE(o.user_email, u.email) AS user_email`;

export const OPS_COLUMNS = 'd.id, d.service_id, d.user_id, d.domain, d.operation, d.status, d.response_code, d.response_detail, d.actor, d.request_summary, d.created_at, d.completed_at';

/** Staff view of an operation. The transfer auth code is never selected. */
export function staffOperation(row: Row) {
  const summary = row.request_summary && typeof row.request_summary === 'object' ? { ...(row.request_summary as Row) } : {};
  for (const key of Object.keys(summary)) if (/auth|code|secret|token|password/i.test(key)) delete summary[key];
  return { ...publicDomainOperation(row), summary, email: String(row.email || '') };
}

async function log(row: Pick<DomainInventoryRow, 'id' | 'userId' | 'domain'>, operation: string, detail: string, summary: Record<string, unknown> = {}) {
  await recordOperation({
    service_id: row.id, user_id: row.userId || null, domain: row.domain, operation,
    idempotency_key: `${operation}:${row.id}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
    status: 'completed', request_summary: summary, response_detail: detail.slice(0, 500), actor: 'staff', completed_at: new Date().toISOString(),
  });
}

async function notify(userId: string, type: 'system' | 'renewal' | 'security', title: string, message: string, email?: Parameters<typeof import('@/lib/notifications/notify').notifyUser>[0]['email']) {
  if (!userId) return null;
  const { notifyUser } = await import('@/lib/notifications/notify');
  return notifyUser({ userId, type, title, message, severity: type === 'system' ? 'info' : 'warn', href: '/portal/domains/', relatedType: 'domain', email }).catch(() => null);
}

export function toSales(orders: Row[], config: PricingConfig, byOrder: Map<string, string>): DomainSale[] {
  const catalog = listDomainTlds();
  const byId = new Map(catalog.map((t) => [t.planId, t]));
  const rates = new Map(config.overrides.map((o) => [o.planId, o]));
  return orders.map((o) => {
    const tld = byId.get(String(o.plan_id || '')) || tldForDomain(String(o.domain || '').toLowerCase(), catalog);
    const serviceId = o.renewal_service_id ? String(o.renewal_service_id) : byOrder.get(String(o.id)) || null;
    return domainSale(o, tld, tld ? rates.get(tld.planId) : undefined, serviceId);
  }).filter((s) => s.totalPaise > 0 || s.netPaise > 0);
}

export async function loadDomainOrders(limit = 5000): Promise<Row[]> {
  return sql(`SELECT ${ORDER_COLUMNS} FROM public.hosting_orders o LEFT JOIN auth.users u ON u.id = o.user_id
    WHERE ${DOMAIN_ORDER_SQL} ORDER BY o.created_at DESC LIMIT $1`, [limit]).catch(() => []);
}

/** Customer-specific renewal price for every inventory row. */
export function customerBooks(config: PricingConfig, accounts: DomainAccountPolicy[], inventory: DomainInventoryRow[]) {
  const owned = new Map<string, number>();
  for (const d of inventory) owned.set(d.userId, (owned.get(d.userId) || 0) + 1);
  const policies = new Map(accounts.map((a) => [a.userId, effectiveAccountPolicy(a)]));
  const cache = new Map<string, { book: ReturnType<typeof buildPriceBook>; config: PricingConfig }>();
  return (userId: string) => {
    let ctx = cache.get(userId);
    if (!ctx) {
      ctx = { config, book: buildPriceBook({ ...config, account: policies.get(userId) || null, ownedDomains: owned.get(userId) || 0, signedIn: true }) };
      cache.set(userId, ctx);
    }
    return ctx;
  };
}

export function renewalFor(ctx: { book: ReturnType<typeof buildPriceBook>; config: PricingConfig }, planId: string) {
  const quote = serverQuote(ctx, planId, 'renew', 1);
  if (!quote) return null;
  return { paise: Math.round(quote.totalPaise / quote.years), discountBps: quote.discountBps, reasons: quote.discountReasons };
}

async function searchOperations(p: Row): Promise<Result> {
  const where = [`d.status <> 'started'`];
  const args: unknown[] = [];
  const add = (clause: string, v: unknown) => { args.push(v); where.push(clause.split('?').join(`$${args.length}`)); };
  const q = str(p.q, 120);
  if (q) add('(d.domain ILIKE ? OR d.response_detail ILIKE ? OR d.operation ILIKE ? OR u.email ILIKE ? OR d.response_code ILIKE ?)', like(q));
  if (str(p.operation)) add('d.operation = ?', str(p.operation, 60));
  if (str(p.status)) add('d.status = ?', str(p.status, 40));
  if (str(p.actor)) add('d.actor = ?', str(p.actor, 60));
  if (UUID_RE.test(str(p.serviceId))) add('d.service_id = ?', str(p.serviceId));
  if (iso(p.from)) add('d.created_at >= ?', iso(p.from));
  if (iso(p.to)) add('d.created_at <= ?', iso(p.to));
  const clause = `WHERE ${where.join(' AND ')}`;
  const limit = Math.min(1000, Math.max(1, Math.trunc(Number(p.limit)) || 50));
  const offset = Math.max(0, Math.trunc(Number(p.offset)) || 0);
  const from = 'FROM public.domain_operations d LEFT JOIN auth.users u ON u.id = d.user_id';
  const [rows, total, facets] = await Promise.all([
    sql(`SELECT ${OPS_COLUMNS}, u.email ${from} ${clause} ORDER BY d.created_at ${p.dir === 'asc' ? 'ASC' : 'DESC'} LIMIT ${limit} OFFSET ${offset}`, args),
    sql(`SELECT count(*)::int AS n, count(*) FILTER (WHERE d.status = 'failed')::int AS failed ${from} ${clause}`, args),
    sql(`SELECT 'operation' AS k, operation AS v, count(*)::int AS n FROM public.domain_operations WHERE status <> 'started' GROUP BY operation
         UNION ALL SELECT 'status', status, count(*)::int FROM public.domain_operations WHERE status <> 'started' GROUP BY status
         UNION ALL SELECT 'actor', actor, count(*)::int FROM public.domain_operations WHERE status <> 'started' AND actor IS NOT NULL GROUP BY actor`),
  ]);
  const facet = (k: string) => facets.filter((f) => f.k === k && f.v).map((f) => ({ value: String(f.v), count: Number(f.n) })).sort((a, b) => b.count - a.count);
  return ok({
    operations: rows.map(staffOperation), total: Number(total[0]?.n || 0), failed: Number(total[0]?.failed || 0),
    facets: { operation: facet('operation'), status: facet('status'), actor: facet('actor') },
  });
}

async function findUser(email: string) {
  const rows = email.includes('@') ? await sql('SELECT id, email FROM auth.users WHERE lower(email) = $1 LIMIT 1', [email.toLowerCase()]) : [];
  return rows[0] ? { id: String(rows[0].id), email: String(rows[0].email) } : null;
}

async function quoteLookup(p: Row): Promise<Result> {
  const input = cleanDomainInput(str(p.domain, 253));
  const domains = expandDomainSearch(input).slice(0, 8);
  if (!domains.length) return err('Enter a domain name or keyword.');
  const email = str(p.email, 254);
  const user = email ? await findUser(email) : null;
  if (email && !user) return err('No customer account uses that email.', 404);
  const kind: DomainOperationKind = p.kind === 'renew' || p.kind === 'transfer' ? p.kind : 'register';
  const years = Math.min(10, Math.max(1, Math.trunc(Number(p.years)) || 1));
  const [ctx, statuses] = await Promise.all([loadPriceBook(user?.id || null, true), checkDomainStatuses(domains)]);
  const catalog = listDomainTlds();
  return ok({
    customer: user?.email || '',
    results: domains.flatMap((domain) => {
      const tld = tldForDomain(domain, catalog);
      const override = tld && ctx.config.overrides.find((o) => o.planId === tld.planId);
      if (!tld || !override) return [];
      const quote = serverQuote(ctx, tld.planId, kind, years);
      const cost = quote ? termCost(override, kind, quote.years) : 0;
      return [{
        domain, tld: tld.tld, planId: tld.planId, availability: statuses.get(domain) || 'unknown', enabled: override.enabled,
        quote, costPaise: cost, profitPaise: quote && cost ? quote.totalPaise - cost : 0,
        economics: extensionEconomics(tld, override, ctx.config.policy),
      }];
    }),
  });
}

async function importDomain(p: Row): Promise<Result> {
  const domain = cleanDomainInput(str(p.domain, 253));
  if (!isRegistrableDomain(domain)) return err('Enter a full domain name.');
  const tld = tldForDomain(domain);
  const plan = tld && getPlan(tld.planId);
  if (!tld || !plan) return err('This extension is not in the domain catalog.');
  const user = await findUser(str(p.email, 254));
  if (!user) return err('No customer account uses that email.', 404);
  const settings = await loadRegistrarSettings();
  const ready = registrarReadiness(settings);
  if (!ready.live) return err(ready.message, 409);
  if (ready.provider !== 'namesilo') {
    return withDomainLock(domain, async () => {
      if (await findInventory(domain)) return err('This domain is already linked to a customer.', 409);
      const { syncSelectedDomain } = await import('@/lib/domains/registrarLive');
      const info = await syncSelectedDomain(settings, domain);
      if (!info.ok) return err(info.message || `${ready.provider} has no record of this domain on the account.`, 409);
      const expires = iso(info.expires);
      if (!expires) return err(`${ready.provider} did not return an expiry date for this domain.`, 409);
      const ctx = await loadPriceBook(user.id);
      const renewal = serverQuote(ctx, tld.planId, 'renew', 1);
      const autoRenew = p.autoRenew !== false;
      const registrar = {
        provider: ready.provider,
        status: 'registered' as const,
        expires,
        nameservers: info.nameservers,
        message: `Linked from the ${ready.provider} account by staff.`,
        checked_at: new Date().toISOString(),
        environment: ready.sandbox ? 'sandbox' as const : 'live' as const,
      };
      const id = await withPgClient(async (c) => {
        await c.query('BEGIN');
        try {
          const planRow = (await c.query('SELECT id FROM public.hosting_plans WHERE id::text = $1', [tld.planId])).rows[0];
          const planId = planRow ? String(planRow.id) : null;
          const order = (await c.query(
            `INSERT INTO public.hosting_orders (user_id, user_email, plan_id, plan_name, plan_tier, billing_cycle, term_months, quantity, subtotal, tax_amount, discount_amount, total, currency, status, payment_method, domain, notes, issued_at)
             VALUES ($1, $2, $3, $4, 'domain', 'annual', 12, 1, 0, 0, 0, 0, 'INR', 'active', 'manual', $5, $6, now()) RETURNING id`,
            [user.id, user.email, planId, plan.name, domain, 'Linked from the registrar account by staff.'],
          )).rows[0];
          const service = (await c.query(
            `INSERT INTO public.hosting_services (user_id, order_id, plan_id, plan_name, tier, billing_cycle, domain, hostname, status, setup_status, provisioning_mode, renewal_date, next_renewal_at, issued_at, specs_json)
             VALUES ($1, $2, $3, $4, 'domain', 'annual', $5, $5, 'active', 'ready', 'manual', $6, $6, now(), $7::jsonb) RETURNING id`,
            [user.id, order.id, planId, plan.name, domain, expires, JSON.stringify({ registrar })],
          )).rows[0];
          const amount = renewal?.totalPaise || 0;
          await c.query(
            `INSERT INTO public.hosting_subscriptions (user_id, service_id, order_id, plan_id, plan_name, billing_cycle, status, current_period_end, amount, amount_paise, currency, auto_renew)
             VALUES ($1, $2, $3, $4, $5, 'annual', $6, $7, $8, $9, 'INR', $10)`,
            [user.id, service.id, order.id, planId, plan.name, autoRenew ? 'active' : 'cancel_at_period_end', expires, amount / 100, amount, autoRenew],
          );
          await c.query('COMMIT');
          return String(service.id);
        } catch (e) {
          await c.query('ROLLBACK');
          throw e;
        }
      });
      await log({ id, userId: user.id, domain }, 'staff-import', `Linked to ${user.email}`);
      await notify(user.id, 'system', `${domain} was added to your account`, `${domain} is now available in your domain console.`);
      return ok({ message: `${domain} linked to ${user.email}.`, serviceId: id });
    });
  }
  const client = nameSiloFromSettings(settings);
  return withDomainLock(domain, async () => {
    if (await findInventory(domain)) return err('This domain is already linked to a customer.', 409);
    const info = await client.getDomainInfo(domain);
    if (!info.ok || !info.data) return err(info.detail || 'NameSilo has no record of this domain on the account.', 409);
    const expires = iso(info.data.expires);
    if (!expires) return err('NameSilo did not return an expiry date for this domain.', 409);
    const ctx = await loadPriceBook(user.id);
    const renewal = serverQuote(ctx, tld.planId, 'renew', 1);
    const autoRenew = p.autoRenew !== false;
    const registrar = { ...registrarPatch(info.data, client.environment, 'Linked from the NameSilo account by staff.'), checked_at: new Date().toISOString() };
    const id = await withPgClient(async (c) => {
      await c.query('BEGIN');
      try {
        const planRow = (await c.query('SELECT id FROM public.hosting_plans WHERE id::text = $1', [tld.planId])).rows[0];
        const planId = planRow ? String(planRow.id) : null;
        const order = (await c.query(
          `INSERT INTO public.hosting_orders (user_id, user_email, plan_id, plan_name, plan_tier, billing_cycle, term_months, quantity, subtotal, tax_amount, discount_amount, total, currency, status, payment_method, domain, notes, issued_at)
           VALUES ($1, $2, $3, $4, 'domain', 'annual', 12, 1, 0, 0, 0, 0, 'INR', 'active', 'manual', $5, $6, now()) RETURNING id`,
          [user.id, user.email, planId, plan.name, domain, 'Linked from the registrar account by staff.'],
        )).rows[0];
        const service = (await c.query(
          `INSERT INTO public.hosting_services (user_id, order_id, plan_id, plan_name, tier, billing_cycle, domain, hostname, status, setup_status, provisioning_mode, renewal_date, next_renewal_at, issued_at, specs_json)
           VALUES ($1, $2, $3, $4, 'domain', 'annual', $5, $5, 'active', 'ready', 'manual', $6, $6, now(), $7::jsonb) RETURNING id`,
          [user.id, order.id, planId, plan.name, domain, expires, JSON.stringify({ registrar })],
        )).rows[0];
        const amount = renewal?.totalPaise || 0;
        await c.query(
          `INSERT INTO public.hosting_subscriptions (user_id, service_id, order_id, plan_id, plan_name, billing_cycle, status, current_period_end, amount, amount_paise, currency, auto_renew)
           VALUES ($1, $2, $3, $4, $5, 'annual', $6, $7, $8, $9, 'INR', $10)`,
          [user.id, service.id, order.id, planId, plan.name, autoRenew ? 'active' : 'cancel_at_period_end', expires, amount / 100, amount, autoRenew],
        );
        await c.query('COMMIT');
        return String(service.id);
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      }
    });
    await log({ id, userId: user.id, domain }, 'staff-import', `Linked to ${user.email}`);
    await notify(user.id, 'system', `${domain} was added to your account`, `${domain} is now available in your domain console.`);
    return ok({ message: `${domain} linked to ${user.email}.`, serviceId: id });
  });
}

export async function setAutoRenew(row: DomainInventoryRow, enabled: boolean): Promise<boolean> {
  let done = await setDomainAutoRenew(row.userId, row.id, enabled);
  if (!done && row.userId) {
    const end = row.renewalDate || iso(row.expires);
    if (!end) return false;
    const ctx = await loadPriceBook(row.userId);
    const amount = serverQuote(ctx, row.planId, 'renew', 1)?.totalPaise || 0;
    const planName = String(row.raw.plan_name || getPlan(row.planId)?.name || 'Domain Registration');
    const rows = await sql(
      `INSERT INTO public.hosting_subscriptions (user_id, service_id, order_id, plan_id, plan_name, billing_cycle, status, current_period_end, amount, amount_paise, currency, auto_renew)
       SELECT $1, $2, $3, $4, $5, 'annual', $6, $7, $8, $9, 'INR', $10
       WHERE NOT EXISTS (SELECT 1 FROM public.hosting_subscriptions WHERE service_id = $2) RETURNING id`,
      [row.userId, row.id, row.raw.order_id || null, row.raw.plan_id || null, planName, enabled ? 'active' : 'cancel_at_period_end', end, amount / 100, amount, enabled],
    );
    done = Boolean(rows[0]);
  }
  if (done) await log(row, enabled ? 'auto-renew-on' : 'auto-renew-off', enabled ? 'Renewal billing on' : 'Renewal billing off');
  return done;
}

export async function remindCustomer(row: DomainInventoryRow): Promise<{ ok: boolean; message: string }> {
  const days = daysUntil(row.expires);
  if (!row.userId || days == null) return { ok: false, message: 'No customer or expiry date.' };
  const recent = await sql(`SELECT 1 FROM public.domain_operations WHERE service_id = $1 AND operation = 'staff-remind' AND created_at > now() - interval '24 hours' LIMIT 1`, [row.id]);
  if (recent[0]) return { ok: false, message: 'A reminder was already sent in the last 24 hours.' };
  const when = new Date(row.expires!).toISOString().slice(0, 10);
  const message = days < 0 ? `${row.domain} expired on ${when}. Renew it from your portal to restore it.` : `${row.domain} expires on ${when}. Renew it from your portal to keep it active.`;
  const res = await notify(row.userId, 'renewal', `${row.domain} ${days < 0 ? 'has expired' : 'expires soon'}`, message, {
    event: 'renewal_reminder', planName: row.domain, serviceId: row.id, daysLeft: Math.max(0, days),
  });
  if (!res?.notificationId) return { ok: false, message: res?.skipped === 'renewal reminders disabled' ? 'The customer turned off renewal reminders.' : 'The reminder could not be sent.' };
  await log(row, 'staff-remind', res.emailed ? 'Portal and email reminder sent' : 'Portal reminder sent');
  return { ok: true, message: res.emailed ? 'Reminder sent by email and in the portal.' : 'Reminder sent in the portal.' };
}

export async function setFrozen(row: DomainInventoryRow, frozen: boolean, reason: string): Promise<{ ok: boolean; message: string }> {
  const prev = (await listStaffControls(row.userId)).get(row.id);
  if (frozen && !reason) return { ok: false, message: 'Enter a reason the customer will see.' };
  await saveStaffControl(row.id, { frozen, freezeReason: frozen ? reason : '', note: prev?.note || '' });
  if (Boolean(prev?.frozen) !== frozen) await log(row, frozen ? 'staff-freeze' : 'staff-unfreeze', reason);
  return { ok: true, message: frozen ? 'Paused.' : 'Resumed.' };
}

export async function domainDetail(row: DomainInventoryRow) {
  const orderId = row.raw.order_id ? String(row.raw.order_id) : null;
  const [ops, orders, subs, config] = await Promise.all([
    sql(`SELECT ${OPS_COLUMNS} FROM public.domain_operations d WHERE d.service_id = $1 AND d.status <> 'started' ORDER BY d.created_at DESC LIMIT 100`, [row.id]),
    sql(`SELECT ${ORDER_COLUMNS} FROM public.hosting_orders o LEFT JOIN auth.users u ON u.id = o.user_id
         WHERE o.id = $1::uuid OR o.renewal_service_id = $2 ORDER BY o.created_at DESC LIMIT 50`, [orderId, row.id]).catch(() => []),
    sql('SELECT id, status, auto_renew, current_period_end, amount, amount_paise FROM public.hosting_subscriptions WHERE service_id = $1 LIMIT 1', [row.id]).catch(() => []),
    loadPricingConfig(),
  ]);
  const sub = subs[0];
  const orderIds = orders.map((o) => String(o.id));
  const [invoices, tickets] = await Promise.all([
    sql(`SELECT id, invoice_number, status, total, amount, due_date, paid_at, created_at FROM public.hosting_invoices
         WHERE order_id = ANY($1::uuid[]) OR ($2::uuid IS NOT NULL AND subscription_id = $2::uuid) ORDER BY created_at DESC LIMIT 50`,
      [orderIds, sub ? String(sub.id) : null]).catch(() => []),
    sql(`SELECT id, COALESCE(title, subject) AS subject, status, priority, created_at FROM public.support_tickets WHERE service_id = $1 ORDER BY created_at DESC LIMIT 20`, [row.id]).catch(() => []),
  ]);
  const tld = listDomainTlds().find((t) => t.planId === row.planId);
  const override = config.overrides.find((o) => o.planId === row.planId);
  const ctx = row.userId ? await loadPriceBook(row.userId) : null;
  const quotes = ctx ? [1, 2, 3, 5].flatMap((y) => {
    const q = serverQuote(ctx, row.planId, 'renew', y, row.expires);
    return q && q.years === y ? [{ years: y, paise: q.totalPaise, listPaise: q.listPaise, costPaise: override ? termCost(override, 'renew', y) : 0 }] : [];
  }) : [];
  return {
    operations: ops.map(staffOperation),
    sales: toSales(orders, config, new Map(orderId ? [[orderId, row.id]] : [])),
    subscription: sub ? { id: String(sub.id), status: String(sub.status || ''), autoRenew: sub.auto_renew !== false, periodEnd: iso(sub.current_period_end), amountPaise: Number(sub.amount_paise) || Math.round(Number(sub.amount || 0) * 100) } : null,
    invoices: invoices.map((i) => ({ id: String(i.id), number: String(i.invoice_number || ''), status: String(i.status || ''), totalPaise: Math.round(Number(i.total ?? i.amount ?? 0) * 100), dueAt: iso(i.due_date), paidAt: iso(i.paid_at), createdAt: iso(i.created_at) })),
    tickets: tickets.map((t) => ({ id: String(t.id), subject: String(t.subject || ''), status: String(t.status || ''), priority: String(t.priority || ''), createdAt: iso(t.created_at) })),
    economics: tld && override ? extensionEconomics(tld, override, config.policy) : null,
    renewalQuotes: quotes,
    registrar: row.registrar,
  };
}

/** Console-wide management actions that do not target one service. */
export async function manageConsole(op: string, p: Row): Promise<Result | null> {
  if (op === 'search-ops') return searchOperations(p);
  if (op === 'quote') return quoteLookup(p);
  if (op === 'import-domain') return importDomain(p);
  if (op === 'transfer-check') {
    const id = str(p.operationId, 64);
    const rows = UUID_RE.test(id) ? await sql(`SELECT domain FROM public.domain_operations WHERE id = $1 AND operation = 'transfer-request'`, [id]) : [];
    if (!rows[0]) return err('Transfer request not found.', 404);
    const settings = await loadRegistrarSettings();
    const ready = registrarReadiness(settings);
    if (!ready.live) return err(ready.message, 409);
    if (ready.provider !== 'namesilo') {
      return err(`${ready.provider} transfer status is checked at the registrar. VaultHost is a reseller, not an ICANN registrar.`, 409);
    }
    const res = await nameSiloFromSettings(settings).checkTransferStatus(String(rows[0].domain));
    return res.ok && res.data ? ok({ transfer: res.data }) : err(res.detail || 'NameSilo has no transfer status for this domain.', 409);
  }
  if (op === 'api-calls') {
    const days = Math.min(365, Math.max(1, Math.trunc(Number(p.days)) || 30));
    const keyId = UUID_RE.test(str(p.keyId)) ? str(p.keyId) : null;
    const rows = await sql(`SELECT a.id, a.endpoint, a.method, a.status_code, a.ip_address, a.response_ms, a.created_at, u.email, k.name
      FROM public.api_key_usage a LEFT JOIN auth.users u ON u.id = a.user_id LEFT JOIN public.api_keys k ON k.id = a.api_key_id
      WHERE a.endpoint LIKE '/api/v1/domains%' AND a.created_at > now() - make_interval(days => $1::int)
        AND ($2::uuid IS NULL OR a.api_key_id = $2::uuid) AND ($3::boolean IS FALSE OR a.status_code >= 400)
      ORDER BY a.created_at DESC LIMIT 500`, [days, keyId, p.errorsOnly === true]);
    return ok({ calls: rows.map((r) => ({ id: String(r.id), endpoint: String(r.endpoint), method: String(r.method), status: Number(r.status_code), ip: String(r.ip_address || ''), ms: Number(r.response_ms || 0), at: iso(r.created_at), email: String(r.email || ''), key: String(r.name || '') })) });
  }
  return null;
}

/** Management actions on one domain service. */
export async function manageDomain(op: string, p: Row, row: DomainInventoryRow): Promise<Result | null> {
  if (op === 'auto-renew') {
    const done = await setAutoRenew(row, p.enabled === true);
    return done ? ok({ message: p.enabled === true ? 'Renewal billing is on.' : 'Renewal billing is off.' }) : err('Renewal billing could not be updated for this domain.', 409);
  }
  if (op === 'remind') {
    const res = await remindCustomer(row);
    return res.ok ? ok({ message: res.message }) : err(res.message, 409);
  }
  if (op === 'billing-date') {
    const at = iso(p.date);
    if (!at) return err('Choose a valid date.');
    if (Date.parse(at) > Date.now() + 11 * 366 * 86_400_000) return err('That date is too far in the future.');
    await sql('UPDATE public.hosting_services SET renewal_date = $2, next_renewal_at = $2, updated_at = now() WHERE id = $1', [row.id, at]);
    await sql('UPDATE public.hosting_subscriptions SET current_period_end = $2, updated_at = now() WHERE service_id = $1', [row.id, at]);
    await log(row, 'staff-billing-date', `${(row.renewalDate || 'unset').slice(0, 10)} → ${at.slice(0, 10)}`);
    return ok({ message: 'Next billing date saved.' });
  }
  if (op === 'record-registration') {
    const expires = iso(p.expires);
    if (!expires || Date.parse(expires) < Date.now() - 86_400_000) return err('Enter the expiry date recorded at the registrar.');
    if (Date.parse(expires) > Date.now() + 11 * 366 * 86_400_000) return err('That expiry date is too far in the future.');
    const nameservers = (Array.isArray(p.nameservers) ? p.nameservers : []).map((h) => str(h, 253).toLowerCase()).filter(Boolean);
    if (nameservers.length && (nameservers.length < 2 || nameservers.length > 13 || nameservers.some((h) => !isHostname(h)))) return err('Enter between 2 and 13 valid nameservers.');
    const provider = str(p.provider, 40).toLowerCase().replace(/[^a-z0-9 _-]/g, '') || row.registrar?.provider || 'namesilo';
    await saveRegistrar(row.raw, {
      provider, status: 'registered', expires: expires.slice(0, 10),
      ...(nameservers.length ? { nameservers } : {}),
      message: str(p.note, 200) || 'Registration recorded by staff.',
    });
    await activateDomainService(row.id);
    await sql('UPDATE public.hosting_services SET renewal_date = $2, next_renewal_at = $2, updated_at = now() WHERE id = $1', [row.id, expires]);
    await sql('UPDATE public.hosting_subscriptions SET current_period_end = $2, updated_at = now() WHERE service_id = $1', [row.id, expires]);
    await log(row, 'staff-record', `Expires ${expires.slice(0, 10)} at ${provider}`);
    await notify(row.userId, 'system', `${row.domain} is active`, `${row.domain} is registered until ${expires.slice(0, 10)}.`);
    return ok({ message: 'Registration recorded and the domain is active.' });
  }
  if (op === 'move-account') {
    const user = await findUser(str(p.email, 254));
    if (!user) return err('No customer account uses that email.', 404);
    if (user.id === row.userId) return err('This domain is already on that account.');
    const reason = str(p.reason, 300);
    if (reason.length < 5) return err('Give a reason for moving this domain.');
    await withPgClient(async (c) => {
      await c.query('BEGIN');
      try {
        await c.query('UPDATE public.hosting_services SET user_id = $2, org_id = NULL, updated_at = now() WHERE id = $1', [row.id, user.id]);
        await c.query('UPDATE public.hosting_subscriptions SET user_id = $2, org_id = NULL, updated_at = now() WHERE service_id = $1', [row.id, user.id]);
        await c.query('DELETE FROM public.domain_user_labels WHERE service_id = $1', [row.id]);
        await c.query('COMMIT');
      } catch (e) {
        await c.query('ROLLBACK');
        throw e;
      }
    });
    await log({ ...row, userId: user.id }, 'staff-move', `Moved to ${user.email}`, { from: row.userId, to: user.id, reason });
    await notify(row.userId, 'security', `${row.domain} was moved`, `${row.domain} was moved to another account by support.`);
    await notify(user.id, 'system', `${row.domain} was added to your account`, `${row.domain} is now available in your domain console.`);
    return ok({ message: `${row.domain} moved to ${user.email}. Past orders stay with the original buyer.` });
  }
  return null;
}
