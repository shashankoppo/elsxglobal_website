/** Server-side dashboard reporting over the full order, customer, and support history. */
import { sql, one } from '@/lib/zerotrust/db';
import { hasAdminPermission, type AdminRole } from '@/lib/billing/adminPrivilege';
import { pickGrain, resolveRange, type Grain } from '@/lib/admin/reportRange';

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v) || 0;
const text = (v: unknown, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const PAID = `(COALESCE(o.status, '') NOT IN ('cancelled', 'canceled', 'refunded', 'payment_failed', 'payment_cancelled', 'failed')
  AND (o.payment_status = 'paid' OR o.status IN ('paid', 'provisioning', 'active', 'completed', 'fulfilled')))`;
const PRODUCT = `CASE WHEN o.plan_id LIKE 'domain-%' OR lower(COALESCE(o.plan_tier, '')) = 'domain' OR o.plan_name ILIKE '%Domain Registration' THEN 'domains'
  ELSE COALESCE(NULLIF(lower(o.plan_tier), ''), 'other') END`;
const METHOD = `COALESCE(NULLIF(lower(o.payment_provider), ''), NULLIF(lower(o.payment_method), ''), 'unknown')`;
const KIND = `CASE WHEN o.renewal_service_id IS NOT NULL THEN 'renewal' ELSE 'new' END`;

const FILTERS: Record<string, string> = {
  product: PRODUCT,
  plan: `COALESCE(o.plan_name, '')`,
  status: `COALESCE(o.status, '')`,
  method: METHOD,
  cycle: `COALESCE(NULLIF(o.billing_cycle, ''), 'unknown')`,
  location: `COALESCE(NULLIF(o.server_location, ''), 'unknown')`,
  country: `COALESCE(NULLIF(upper(o.billing_country), ''), 'unknown')`,
  kind: KIND,
};

const STEP: Record<Grain, string> = { hour: '1 hour', day: '1 day', week: '1 week', month: '1 month' };

function orderWhere(p: Row) {
  const args: unknown[] = [];
  const where: string[] = [];
  for (const [key, expr] of Object.entries(FILTERS)) {
    const v = text(p[key]);
    if (v) { args.push(v); where.push(`${expr} = $${args.length}`); }
  }
  const customer = text(p.customer);
  if (customer) {
    args.push(`%${customer.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(`o.user_email ILIKE $${args.length}`);
  }
  return { args, where };
}

function scoped(base: { args: unknown[]; where: string[] }, from: string | null, to: string) {
  const args = [...base.args];
  const where = [...base.where];
  if (from) { args.push(from); where.push(`o.created_at >= $${args.length}`); }
  args.push(to); where.push(`o.created_at < $${args.length}`);
  return { args, clause: `WHERE ${where.join(' AND ')}` };
}

async function totals(base: ReturnType<typeof orderWhere>, from: string | null, to: string, finance: boolean, support: boolean) {
  const s = scoped(base, from, to);
  const window = (col: string) => `${from ? `${col} >= $1 AND ` : ''}${col} < $${from ? 2 : 1}`;
  const wargs = from ? [from, to] : [to];
  const [o, rest] = await Promise.all([
    finance ? one(`SELECT count(*) AS orders,
        count(*) FILTER (WHERE ${PAID}) AS paid_orders,
        COALESCE(sum(o.total) FILTER (WHERE ${PAID}), 0) AS revenue,
        COALESCE(sum(o.tax_amount) FILTER (WHERE ${PAID}), 0) AS tax,
        COALESCE(sum(o.discount_amount) FILTER (WHERE ${PAID}), 0) AS discounts,
        COALESCE(sum(o.total) FILTER (WHERE o.status = 'refunded'), 0) AS refunds,
        COALESCE(sum(o.total) FILTER (WHERE o.status IN ('pending', 'pending_payment', 'pending_verification')), 0) AS unpaid,
        count(DISTINCT o.user_id) FILTER (WHERE ${PAID}) AS buyers,
        count(*) FILTER (WHERE ${PAID} AND o.renewal_service_id IS NOT NULL) AS renewals
      FROM public.hosting_orders o ${s.clause}`, s.args) : Promise.resolve(null),
    one(`SELECT
        (SELECT count(*) FROM auth.users WHERE ${window('created_at')}) AS signups,
        (SELECT count(*) FROM public.hosting_services WHERE ${window('created_at')}) AS services,
        (SELECT count(*) FROM public.leads WHERE ${window('created_at')}) AS leads,
        ${support ? `(SELECT count(*) FROM public.support_tickets WHERE ${window('created_at')}) AS tickets,
        (SELECT count(*) FROM public.support_tickets WHERE ${window('resolved_at')}) AS resolved,
        (SELECT avg(extract(epoch FROM first_response_at - created_at)) / 60 FROM public.support_tickets WHERE first_response_at IS NOT NULL AND ${window('created_at')}) AS response_min,
        (SELECT avg(csat_score) FROM public.support_tickets WHERE csat_score IS NOT NULL AND ${window('created_at')}) AS csat`
        : `0 AS tickets, 0 AS resolved, NULL AS response_min, NULL AS csat`}`, wargs),
  ]);
  const paid = num(o?.paid_orders);
  const revenue = num(o?.revenue);
  const orders = num(o?.orders);
  return {
    revenue, orders, paidOrders: paid,
    aov: paid ? revenue / paid : 0,
    conversion: orders ? (paid / orders) * 100 : 0,
    tax: num(o?.tax), discounts: num(o?.discounts), refunds: num(o?.refunds), unpaid: num(o?.unpaid),
    buyers: num(o?.buyers), renewals: num(o?.renewals),
    signups: num(rest?.signups), services: num(rest?.services), leads: num(rest?.leads),
    tickets: num(rest?.tickets), resolved: num(rest?.resolved),
    responseMin: rest?.response_min == null ? null : num(rest.response_min),
    csat: rest?.csat == null ? null : num(rest.csat),
  };
}

export async function loadDashboardAnalytics(p: Row, role: AdminRole) {
  const finance = hasAdminPermission(role, 'admin.orders.read');
  const support = hasAdminPermission(role, 'admin.tickets.read');
  const range = resolveRange(p);
  let start = range.from;
  if (start == null) {
    const first = await one(`SELECT LEAST((SELECT min(created_at) FROM public.hosting_orders), (SELECT min(created_at) FROM auth.users)) AS t`);
    start = first?.t ? new Date(first.t as string).getTime() : range.to - 30 * 86_400_000;
  }
  const grain = pickGrain(p.grain, start, range.to);
  const from = new Date(start).toISOString();
  const to = new Date(range.to).toISOString();
  const base = orderWhere(p);
  const s = scoped(base, from, to);
  const bucket = (col: string) => `date_trunc('${grain}', (${col}) AT TIME ZONE 'Asia/Kolkata')`;
  const n = s.args.length;

  const seriesSql = `WITH b AS (
      SELECT generate_series(${bucket(`$${n + 1}::timestamptz`)}, ${bucket(`$${n + 2}::timestamptz - interval '1 millisecond'`)}, interval '${STEP[grain]}') AS t
    ), o AS (
      SELECT ${bucket('o.created_at')} AS t, count(*) AS orders, count(*) FILTER (WHERE ${PAID}) AS paid,
        COALESCE(sum(o.total) FILTER (WHERE ${PAID}), 0) AS revenue
      FROM public.hosting_orders o ${s.clause} GROUP BY 1
    ), u AS (SELECT ${bucket('created_at')} AS t, count(*) AS c FROM auth.users WHERE created_at >= $${n + 1} AND created_at < $${n + 2} GROUP BY 1),
    sv AS (SELECT ${bucket('created_at')} AS t, count(*) AS c FROM public.hosting_services WHERE created_at >= $${n + 1} AND created_at < $${n + 2} GROUP BY 1),
    tk AS (SELECT ${bucket('created_at')} AS t, count(*) AS c FROM public.support_tickets WHERE created_at >= $${n + 1} AND created_at < $${n + 2} GROUP BY 1)
    SELECT to_char(b.t, 'YYYY-MM-DD"T"HH24:MI') AS t, COALESCE(o.orders, 0) AS orders, COALESCE(o.paid, 0) AS paid, COALESCE(o.revenue, 0) AS revenue,
      COALESCE(u.c, 0) AS signups, COALESCE(sv.c, 0) AS services, COALESCE(tk.c, 0) AS tickets
    FROM b LEFT JOIN o ON o.t = b.t LEFT JOIN u ON u.t = b.t LEFT JOIN sv ON sv.t = b.t LEFT JOIN tk ON tk.t = b.t ORDER BY b.t`;

  const breakdown = (expr: string, limit = 10) => sql(`SELECT ${expr} AS k, count(*) AS orders, count(*) FILTER (WHERE ${PAID}) AS paid,
      COALESCE(sum(o.total) FILTER (WHERE ${PAID}), 0) AS revenue FROM public.hosting_orders o ${s.clause}
      GROUP BY 1 ORDER BY revenue DESC, orders DESC LIMIT ${limit}`, s.args);
  const dims = ['product', 'plan', 'status', 'method', 'cycle', 'location', 'country', 'kind'];

  const [current, previous, series, groups, customers, options, recentOrders, recentTickets, services, activity] = await Promise.all([
    totals(base, from, to, finance, support),
    range.prevFrom != null ? totals(base, new Date(range.prevFrom).toISOString(), new Date(range.prevTo!).toISOString(), finance, support) : Promise.resolve(null),
    sql(seriesSql, [...s.args, from, to]),
    finance ? Promise.all(dims.map((d) => breakdown(FILTERS[d]))) : Promise.resolve([] as Row[][]),
    finance ? sql(`SELECT o.user_id, COALESCE(max(o.user_email), '') AS email, count(*) AS orders, sum(o.total) AS revenue
      FROM public.hosting_orders o ${s.clause} AND ${PAID} GROUP BY o.user_id ORDER BY revenue DESC NULLS LAST LIMIT 10`, s.args) : Promise.resolve([] as Row[]),
    finance ? sql(`SELECT ${dims.map((d) => `array_agg(DISTINCT ${FILTERS[d]}) AS ${d}`).join(', ')} FROM public.hosting_orders o`) : Promise.resolve([] as Row[]),
    finance ? sql(`SELECT o.id, o.plan_name, o.status, o.total, o.created_at, o.user_email, o.domain FROM public.hosting_orders o ${s.clause} ORDER BY o.created_at DESC LIMIT 25`, s.args) : Promise.resolve([] as Row[]),
    support ? sql(`SELECT id, COALESCE(title, subject) AS subject, status, priority, created_at, user_email FROM public.support_tickets
      WHERE created_at >= $1 AND created_at < $2 ORDER BY created_at DESC LIMIT 25`, [from, to]) : Promise.resolve([] as Row[]),
    sql(`SELECT COALESCE(status, 'unknown') AS k, count(*) AS c FROM public.hosting_services GROUP BY 1 ORDER BY c DESC`),
    hasAdminPermission(role, 'admin.activity') ? sql(`SELECT id, admin_email, type, description, created_at FROM public.admin_activity_log
      WHERE created_at >= $1 AND created_at < $2 ORDER BY created_at DESC LIMIT 25`, [from, to]) : Promise.resolve([] as Row[]),
  ]);

  const shape = (r: Row) => ({ key: String(r.k || 'unknown'), orders: num(r.orders), paid: num(r.paid), revenue: num(r.revenue) });
  const opts: Record<string, string[]> = {};
  for (const d of dims) opts[d] = ((options[0]?.[d] as string[] | null) || []).filter(Boolean).sort().slice(0, 200);

  return {
    range: { key: range.key, from, to, grain, compared: Boolean(previous) },
    finance, support, current, previous,
    series: series.map((r) => ({
      t: String(r.t), orders: finance ? num(r.orders) : 0, paid: finance ? num(r.paid) : 0, revenue: finance ? num(r.revenue) : 0,
      signups: num(r.signups), services: num(r.services), tickets: support ? num(r.tickets) : 0,
    })),
    breakdowns: Object.fromEntries(groups.map((g, i) => [dims[i], g.map(shape)])),
    customers: customers.map((c) => ({ userId: String(c.user_id || ''), email: String(c.email || ''), orders: num(c.orders), revenue: num(c.revenue) })),
    options: opts,
    recentOrders, recentTickets, activity,
    services: services.map((r) => ({ key: String(r.k), count: num(r.c) })),
  };
}
