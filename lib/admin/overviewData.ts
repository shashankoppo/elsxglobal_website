/**
 * Admin overview reads. Each view is one aggregated SQL statement on the pooled
 * connection, so the figures are consistent and never silently become zero.
 */
import { withPgClient } from '@/lib/db/pgFallback';

type Row = Record<string, unknown>;

async function single<T>(sql: string): Promise<T> {
  return withPgClient(async (client) => {
    const res = await client.query(sql);
    return res.rows[0] as T;
  });
}

const num = (v: unknown) => Number(v) || 0;

function trend(current: number, previous: number): number {
  if (previous > 0) return Number((((current - previous) / previous) * 100).toFixed(1));
  return current > 0 ? 100 : 0;
}

export const STATS_SQL = `
WITH o AS (
  SELECT COALESCE(total, 0)::numeric AS total, status, created_at, plan_name,
         (COALESCE(payment_status, '') = 'paid' OR COALESCE(status, '') IN ('paid', 'provisioning', 'active', 'completed', 'fulfilled')) AS counted
  FROM public.hosting_orders
), agg AS (
  SELECT
    count(*) AS total_orders,
    COALESCE(sum(total) FILTER (WHERE counted), 0) AS revenue,
    count(*) FILTER (WHERE status IN ('pending', 'pending_payment', 'pending_verification', 'processing')) AS pending,
    COALESCE(sum(total) FILTER (WHERE counted AND created_at >= now() - interval '7 days'), 0) AS rev_week,
    COALESCE(sum(total) FILTER (WHERE counted AND created_at >= now() - interval '14 days' AND created_at < now() - interval '7 days'), 0) AS rev_prev,
    count(*) FILTER (WHERE created_at >= now() - interval '7 days') AS ord_week,
    count(*) FILTER (WHERE created_at >= now() - interval '14 days' AND created_at < now() - interval '7 days') AS ord_prev
  FROM o
)
SELECT agg.*,
  (SELECT COALESCE(jsonb_object_agg(plan_name, s), '{}'::jsonb) FROM (
     SELECT plan_name, sum(total) AS s FROM o WHERE counted AND COALESCE(plan_name, '') <> '' GROUP BY plan_name
  ) t) AS by_tier,
  (SELECT count(*) FROM public.hosting_plans WHERE is_active = true) AS plans,
  (SELECT count(*) FROM public.support_tickets WHERE status = 'open') AS tickets,
  (SELECT count(*) FROM public.hosting_invoices WHERE status IN ('pending', 'draft', 'unpaid', 'overdue')) AS invoices,
  (SELECT count(*) FROM public.hosting_services WHERE status IN ('active', 'provisioning')) AS services,
  (SELECT count(*) FROM auth.users) AS users,
  (SELECT count(*) FROM auth.users WHERE created_at >= now() - interval '7 days') AS new_users
FROM agg`;

export async function loadAdminStats() {
  const r = await single<Row>(STATS_SQL);
  const revenueThisWeek = num(r.rev_week);
  const revenueLastWeek = num(r.rev_prev);
  const ordersThisWeek = num(r.ord_week);
  const ordersLastWeek = num(r.ord_prev);
  const revenueByTier: Record<string, number> = {};
  for (const [k, v] of Object.entries((r.by_tier || {}) as Row)) revenueByTier[k] = num(v);
  return {
    totalRevenue: num(r.revenue),
    totalOrders: num(r.total_orders),
    activeServices: num(r.services),
    pendingOrders: num(r.pending),
    openTickets: num(r.tickets),
    unpaidInvoices: num(r.invoices),
    activePlans: num(r.plans),
    totalTransactions: num(r.total_orders),
    revenueThisWeek,
    revenueLastWeek,
    revenueTrend: trend(revenueThisWeek, revenueLastWeek),
    ordersThisWeek,
    ordersLastWeek,
    ordersTrend: trend(ordersThisWeek, ordersLastWeek),
    newUsersThisWeek: num(r.new_users),
    totalUsers: num(r.users),
    revenueByTier,
  };
}

function latest(table: string, cols: string, where: string, limit: number) {
  return `(SELECT COALESCE(jsonb_agg(q ORDER BY q.created_at DESC), '[]'::jsonb) FROM (
    SELECT ${cols} FROM public.${table} WHERE ${where} ORDER BY created_at DESC LIMIT ${limit}
  ) q)`;
}

export const QUEUE_SQL = `SELECT
  ${latest('hosting_orders', 'id, plan_name, domain, status, total, created_at', "status IN ('pending','pending_payment','pending_verification','processing','provisioning','paid')", 12)} AS orders,
  ${latest('support_tickets', 'id, subject, status, priority, created_at', "status IN ('open','in_progress','pending')", 12)} AS tickets,
  ${latest('hosting_invoices', 'id, invoice_number, status, amount, created_at', "status IN ('unpaid','draft','overdue')", 12)} AS invoices,
  ${latest('hosting_services', 'id, plan_name, hostname, status, created_at', "status IN ('provisioning','pending_provisioning','awaiting_credentials','awaiting_setup','awaiting_ip')", 12)} AS services,
  ${latest('leads', 'id, full_name, work_email, status, created_at', "status = 'new' OR status IS NULL", 8)} AS leads,
  ${latest('partner_applications', 'id, company_name, program, status, created_at', "status IN ('pending','review','approved')", 8)} AS partner_applications,
  ${latest('partner_ops_items', 'id, title, program, status, created_at', "status <> 'closed'", 8)} AS partner_ops,
  ${latest('transactions', 'id, order_id, amount, status, created_at', "status IN ('pending','initiated')", 8)} AS tx,
  ${latest('payment_transactions', 'id, order_id, amount, status, created_at', "status IN ('pending','initiated')", 8)} AS ptx`;

export async function loadOpsQueue() {
  const r = await single<Record<string, Row[]>>(QUEUE_SQL);
  return {
    orders: r.orders,
    tickets: r.tickets,
    invoices: r.invoices,
    services: r.services,
    leads: r.leads,
    partnerApplications: r.partner_applications,
    partnerOps: r.partner_ops,
    payments: [...r.tx, ...r.ptx].slice(0, 12),
  };
}

export const DIAGNOSTICS_SQL = `SELECT
  (SELECT count(*) FROM public.hosting_plans) AS plans,
  (SELECT count(*) FROM public.hosting_orders) AS orders,
  (SELECT count(*) FROM public.hosting_services) AS services,
  (SELECT count(*) FROM public.infrastructure_nodes) AS nodes,
  (SELECT count(*) FROM public.infrastructure_nodes WHERE status = 'online') AS nodes_online,
  (SELECT count(*) FROM public.hosting_coupons) AS coupons,
  (SELECT to_jsonb(s) FROM public.provisioning_settings s WHERE s.id = 1) AS cfg`;

export async function loadDiagnostics() {
  const r = await single<Row>(DIAGNOSTICS_SQL);
  return {
    counts: {
      plans: num(r.plans),
      orders: num(r.orders),
      services: num(r.services),
      nodesTotal: num(r.nodes),
      nodesOnline: num(r.nodes_online),
      coupons: num(r.coupons),
    },
    cfg: (r.cfg || {}) as Row,
  };
}
