/**
 * Unified log explorer. Each source maps its table onto one shape and selects
 * only safe columns: no tokens, signatures, message bodies, or raw payloads.
 */
import { sql, one, iso } from '@/lib/zerotrust/db';
import { hasAdminPermission, type AdminPermission, type AdminRole } from '@/lib/billing/adminPrivilege';
import { resolveRange } from '@/lib/admin/reportRange';

type Row = Record<string, unknown>;

export type LogSource = {
  id: string;
  label: string;
  group: string;
  permission: AdminPermission;
  table: string;
  time?: string;
  join?: string;
  kind: string;
  status: string;
  actor?: string;
  target?: string;
  message?: string;
  ip?: string;
  error?: string;
  detail?: string;
  href?: string;
};

const user = 'LEFT JOIN auth.users u ON u.id = t.user_id';
const fail = (col: string) => `lower(COALESCE(${col}, '')) ~ '(fail|error|dead|denied|reject|blocked|cancel)'`;

export const LOG_SOURCES: LogSource[] = [
  { id: 'staff', label: 'Staff activity', group: 'Security', permission: 'admin.activity', table: 'admin_activity_log', kind: 't.type', status: `'done'`, actor: 't.admin_email', message: 't.description', detail: 't.metadata', href: '/admin/activity/' },
  { id: 'logins', label: 'Staff sign-ins', group: 'Security', permission: 'admin.superuser', table: 'staff_login_events', kind: `'sign-in'`, status: `CASE WHEN t.success THEN 'success' ELSE 'failed' END`, actor: 't.email', ip: 't.ip', error: 't.success IS NOT TRUE' },
  { id: 'gateway', label: 'Approval gateway', group: 'Security', permission: 'admin.approvals', table: 'action_gateway_audit_logs', time: 'timestamp', kind: 't.action_verb', status: 't.outcome', actor: `t.actor_id || ' (' || t.actor_role || ')'`, target: `t.resource_type || ':' || t.resource_id`, message: `'Risk tier ' || t.risk_tier`, ip: 't.client_ip', error: fail('t.outcome'), detail: `jsonb_build_object('intent', t.intent_id, 'approver', t.approver_staff_id, 'service', t.target_service, 'resource', t.resource_uri)` },
  { id: 'zerotrust', label: 'Zero Trust access', group: 'Security', permission: 'admin.diagnostics', table: 'zt_events', join: user, kind: 't.kind', status: 't.outcome', actor: 't.actor', target: 'u.email', message: 't.detail', ip: 't.ip', error: `t.outcome = 'denied'`, detail: `jsonb_build_object('app', t.app_id, 'tunnel', t.tunnel_id)` },
  { id: 'api', label: 'API requests', group: 'Security', permission: 'admin.diagnostics', table: 'api_key_usage', join: `${user} LEFT JOIN public.api_keys k ON k.id = t.api_key_id`, kind: 't.method', status: `COALESCE(t.status_code::text, '')`, actor: 'u.email', target: 'k.name', message: 't.endpoint', ip: 't.ip_address', error: 't.status_code >= 400', detail: `jsonb_build_object('response_ms', t.response_ms, 'key', k.key_prefix, 'user_agent', t.user_agent)` },
  { id: 'payments', label: 'Payments', group: 'Billing', permission: 'admin.orders.read', table: 'payment_transactions', kind: `COALESCE(t.gateway, 'payment')`, status: 't.status', actor: 't.customer_email', target: 't.gateway_transaction_id', message: `'₹' || COALESCE(t.amount, t.amount_paise / 100.0, 0)`, error: fail('t.status'), detail: `jsonb_build_object('order', t.order_id, 'notes', t.notes)` },
  { id: 'webhooks', label: 'Payment webhooks', group: 'Billing', permission: 'admin.orders.read', table: 'payment_webhook_events', kind: `COALESCE(t.event_type, t.provider)`, status: 't.status', actor: 't.provider', target: 't.payment_id', message: 't.event_id', error: fail('t.status'), detail: `jsonb_build_object('order', t.hosting_order_id, 'razorpay_order', t.razorpay_order_id)` },
  { id: 'renewals', label: 'Renewal reminders', group: 'Billing', permission: 'admin.orders.read', table: 'renewal_reminder_log', time: 'sent_at', join: `${user} LEFT JOIN public.hosting_services s ON s.id = t.service_id`, kind: `t.reminder_day || ' day reminder'`, status: `'sent'`, actor: `'system'`, target: 'u.email', message: 'COALESCE(s.domain, s.hostname, s.plan_name)' },
  { id: 'domains', label: 'Domain operations', group: 'Domains', permission: 'admin.provision', table: 'domain_operations', join: user, kind: 't.operation', status: 't.status', actor: `COALESCE(t.actor, '') || COALESCE(' · ' || u.email, '')`, target: 't.domain', message: 't.response_detail', error: fail('t.status'), detail: `jsonb_build_object('code', t.response_code, 'service', t.service_id, 'completed', t.completed_at)`, href: '/admin/domains/?view=activity' },
  { id: 'domain-sync', label: 'Domain sync runs', group: 'Domains', permission: 'admin.provision', table: 'domain_sync_runs', time: 'started_at', kind: 't.trigger', status: 't.status', actor: 't.trigger', message: `t.checked || ' checked, ' || t.changed || ' changed, ' || t.failed || ' failed'`, error: `t.failed > 0 OR ${fail('t.status')}`, detail: 't.summary' },
  { id: 'domain-pricing', label: 'Domain pricing changes', group: 'Domains', permission: 'admin.plans.write', table: 'domain_price_history', kind: 't.scope', status: `'saved'`, actor: 't.actor', message: 't.summary', detail: 't.changes' },
  { id: 'jobs', label: 'Background jobs', group: 'Operations', permission: 'admin.read', table: 'orchestration_jobs', kind: 't.job_type', status: 't.state', actor: `'system'`, target: `'attempt ' || t.attempts || '/' || t.max_attempts`, message: 't.last_error', error: fail('t.state'), detail: `jsonb_build_object('next_run', t.next_run_at, 'updated', t.updated_at)`, href: '/admin/orchestration/' },
  { id: 'automation', label: 'Automation runs', group: 'Operations', permission: 'admin.read', table: 'automation_runs', kind: 't.trigger_event', status: 't.status', actor: `'automation'`, target: 't.rule_id::text', message: 't.detail', error: fail('t.status') },
  { id: 'bus', label: 'Platform events', group: 'Operations', permission: 'admin.diagnostics', table: 'platform_bus_events', join: 'LEFT JOIN auth.users u ON u.id = t.actor_user_id', kind: 't.event_type', status: 't.channel', actor: 'u.email', target: `COALESCE(t.model_id, '') || ' ' || COALESCE(t.record_id, '')`, message: 't.audience' },
  { id: 'workers', label: 'Worker logs', group: 'Operations', permission: 'admin.diagnostics', table: 'cloud_worker_logs', time: 'timestamp', kind: `COALESCE(t.method, 'worker')`, status: `COALESCE(t.level, t.status_code::text)`, target: 't.path', message: 't.message', error: `lower(COALESCE(t.level, '')) IN ('error', 'fatal') OR t.status_code >= 500`, detail: `jsonb_build_object('worker', t.worker_id, 'status', t.status_code, 'ms', t.duration_ms)` },
  { id: 'partner-webhooks', label: 'Partner webhooks', group: 'Operations', permission: 'admin.diagnostics', table: 'reseller_webhook_deliveries', kind: 't.event_type', status: `CASE WHEN t.success THEN 'delivered' ELSE 'failed' END`, target: 't.reseller_id::text', message: `'HTTP ' || COALESCE(t.response_status::text, '—') || ', attempt ' || t.attempt`, error: 't.success IS NOT TRUE' },
  { id: 'allocations', label: 'Resource allocations', group: 'Operations', permission: 'admin.read', table: 'resource_allocation_events', kind: 't.event_type', status: `'recorded'`, actor: 't.actor_email', target: 't.allocation_id::text', message: 't.reason' },
  { id: 'mail', label: 'Email outbox', group: 'Messaging', permission: 'admin.read', table: 'mail_outbox', kind: `COALESCE(t.template, 'email')`, status: 't.status', actor: 't.provider', target: 't.recipient', message: `t.subject || COALESCE(' — ' || t.last_error, '')`, error: fail('t.status'), detail: `jsonb_build_object('attempts', t.attempts, 'sent', t.sent_at, 'related', t.related_type, 'related_id', t.related_id)` },
  { id: 'email-log', label: 'Email log', group: 'Messaging', permission: 'admin.read', table: 'email_log', kind: `COALESCE(t.template, 'email')`, status: 't.status', target: 't.recipient', message: `t.subject || COALESCE(' — ' || t.error, '')`, error: fail('t.status') },
  { id: 'notifications', label: 'Customer notifications', group: 'Messaging', permission: 'admin.users.read', table: 'notifications', join: user, kind: 't.type', status: `CASE WHEN t.read THEN 'read' ELSE 'unread' END`, target: 'u.email', message: `t.title || COALESCE(' — ' || t.message, '')`, error: `t.severity = 'error'` },
  { id: 'alerts', label: 'Staff alerts', group: 'Messaging', permission: 'admin.activity', table: 'admin_notifications', join: user, kind: `COALESCE(t.category, t.type)`, status: 't.severity', target: 'u.email', message: `t.title || COALESCE(' — ' || t.message, '')`, error: `t.severity IN ('error', 'critical')` },
  { id: 'lifecycle', label: 'Account lifecycle', group: 'Messaging', permission: 'admin.users.read', table: 'account_lifecycle_events', join: user, kind: 't.journey', status: 't.stage', actor: 't.actor', target: 'u.email', message: 't.note' },
];

export function sourcesFor(role: AdminRole) {
  return LOG_SOURCES.filter((s) => hasAdminPermission(role, s.permission));
}

const SECRET = /(pass(word)?|secret|token|hmac|signature|auth_?code|api_?key|private|credential|otp|cookie)/i;

export function redactLog(value: unknown, depth = 0): unknown {
  if (value == null || typeof value !== 'object') return typeof value === 'string' ? value.slice(0, 2000) : value;
  if (depth > 4) return '…';
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redactLog(v, depth + 1));
  return Object.fromEntries(Object.entries(value as Row).slice(0, 60).map(([k, v]) => [k, SECRET.test(k) ? '[hidden]' : redactLog(v, depth + 1)]));
}

const text = (v: unknown, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function select(s: LogSource) {
  const col = (expr: string | undefined, name: string) => `left(COALESCE((${expr || 'NULL'})::text, ''), 1000) AS ${name}`;
  return `SELECT t.id::text AS id, t.${s.time || 'created_at'} AS at, ${col(s.kind, 'kind')}, ${col(s.status, 'status')}, ${col(s.actor, 'actor')},
    ${col(s.target, 'target')}, ${col(s.message, 'message')}, ${col(s.ip, 'ip')}, COALESCE(${s.error || 'false'}, false) AS failed,
    ${s.detail ? `to_jsonb(${s.detail})` : 'NULL::jsonb'} AS detail
    FROM public.${s.table} t ${s.join || ''}`;
}

function windowed(s: LogSource, from: string | null, to: string, args: unknown[]) {
  const time = `t.${s.time || 'created_at'}`;
  const parts: string[] = [];
  if (from) { args.push(from); parts.push(`${time} >= $${args.length}`); }
  args.push(to); parts.push(`${time} < $${args.length}`);
  return parts.join(' AND ');
}

type Point = { t: string; total: number; errors: number };

/** Add empty buckets so quiet periods show as gaps on the chart. */
export function fillTimeline(points: Point[], grain: 'hour' | 'day' | 'month', from: number | null, to: number): Point[] {
  if (!points.length) return points;
  const IST = 330 * 60_000;
  const parse = (t: string) => Date.parse(`${t}:00Z`);
  const floor = (ms: number) => {
    const d = new Date(ms + IST);
    if (grain === 'month') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    if (grain === 'day') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours());
  };
  const byT = new Map(points.map((p) => [p.t, p]));
  const out: Point[] = [];
  const end = floor(to - 1);
  for (let t = from == null ? parse(points[0].t) : floor(from); t <= end && out.length < 400;) {
    const key = new Date(t).toISOString().slice(0, 16);
    out.push(byT.get(key) || { t: key, total: 0, errors: 0 });
    const d = new Date(t);
    t = grain === 'month' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) : t + (grain === 'day' ? 86_400_000 : 3_600_000);
  }
  return out.length >= points.length ? out : points;
}

export async function searchPlatformLogs(p: Row, role: AdminRole) {
  const allowed = sourcesFor(role);
  const range = resolveRange({ range: p.range || '7d', from: p.from, to: p.to });
  const from = range.from == null ? null : new Date(range.from).toISOString();
  const to = new Date(range.to).toISOString();
  const catalog = allowed.map(({ id, label, group, href }) => ({ id, label, group, href: href || '' }));

  if (p.summary === true) {
    const counts = await Promise.all(allowed.map(async (s) => {
      const args: unknown[] = [];
      const w = windowed(s, from, to, args);
      const r = await one(`SELECT count(*) AS n, count(*) FILTER (WHERE COALESCE(${s.error || 'false'}, false)) AS e FROM public.${s.table} t WHERE ${w}`, args).catch(() => null);
      return { id: s.id, total: r ? Number(r.n) : null, errors: r ? Number(r.e) : null };
    }));
    return { sources: catalog, counts };
  }

  const source = allowed.find((s) => s.id === text(p.source, 40)) || (p.source ? null : allowed[0]);
  if (!source) return null;

  const args: unknown[] = [];
  const inner = `${select(source)} WHERE ${windowed(source, from, to, args)}`;
  const baseArgs = [...args];
  const where: string[] = [];
  const add = (clause: string, v: unknown) => { args.push(v); where.push(clause.split('?').join(`$${args.length}`)); };
  const q = text(p.q, 120);
  if (q) add(`(kind ILIKE ? OR status ILIKE ? OR actor ILIKE ? OR target ILIKE ? OR message ILIKE ? OR ip ILIKE ? OR id = replace(replace(?, '%', ''), '\\', ''))`, `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  if (text(p.kind)) add('kind = ?', text(p.kind));
  if (text(p.status)) add('status = ?', text(p.status));
  if (text(p.actor)) add('actor = ?', text(p.actor));
  if (p.errorsOnly === true) where.push('failed');
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = Math.min(1000, Math.max(1, Math.trunc(Number(p.limit)) || 50));
  const offset = Math.max(0, Math.trunc(Number(p.offset)) || 0);
  const span = (range.to - (range.from ?? range.to - 365 * 86_400_000)) / 86_400_000;
  const grain = span <= 2 ? 'hour' : span <= 120 ? 'day' : 'month';

  const [rows, total, facets, timeline] = await Promise.all([
    sql(`SELECT * FROM (${inner}) l ${clause} ORDER BY at ${p.dir === 'asc' ? 'ASC' : 'DESC'}, id LIMIT ${limit} OFFSET ${offset}`, args),
    one(`SELECT count(*) AS n, count(*) FILTER (WHERE failed) AS e FROM (${inner}) l ${clause}`, args),
    sql(`WITH l AS (${inner})
      (SELECT 'kind' AS f, kind AS v, count(*) AS n FROM l WHERE kind <> '' GROUP BY kind ORDER BY n DESC LIMIT 100)
      UNION ALL (SELECT 'status', status, count(*) FROM l WHERE status <> '' GROUP BY status ORDER BY 3 DESC LIMIT 50)
      UNION ALL (SELECT 'actor', actor, count(*) FROM l WHERE actor <> '' GROUP BY actor ORDER BY 3 DESC LIMIT 100)`, baseArgs),
    sql(`SELECT to_char(date_trunc('${grain}', at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM-DD"T"HH24:MI') AS t, count(*) AS n, count(*) FILTER (WHERE failed) AS e
      FROM (${inner}) l ${clause} GROUP BY 1 ORDER BY 1`, args),
  ]);
  const facet = (f: string) => facets.filter((r) => r.f === f).map((r) => ({ value: String(r.v), count: Number(r.n) }));
  return {
    sources: catalog,
    source: source.id,
    rows: rows.map((r) => ({ ...r, at: iso(r.at), detail: redactLog(r.detail) })),
    total: Number(total?.n) || 0,
    errors: Number(total?.e) || 0,
    facets: { kind: facet('kind'), status: facet('status'), actor: facet('actor') },
    timeline: fillTimeline(timeline.map((r) => ({ t: String(r.t), total: Number(r.n), errors: Number(r.e) })), grain, range.from, range.to),
    grain,
  };
}
