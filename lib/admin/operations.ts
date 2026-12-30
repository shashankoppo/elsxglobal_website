/** Admin operations actions. Auth and action RBAC run in /api/admin before dispatch. */
import { sql, one, iso } from '@/lib/zerotrust/db';
import { hasAdminPermission, type AdminPermission, type AdminRole } from '@/lib/billing/adminPrivilege';
import { normalizeFilters } from '@/lib/admin/deskFilters';

type Row = Record<string, unknown>;
type Ctx = {
  action: string;
  payload: Row;
  user: { id: string; email?: string | null };
  role: AdminRole;
  log: (type: string, description: string, metadata?: Row) => Promise<void>;
};
type Result = { status: number; body: Row };

export const OPS_ACTIONS = new Set([
  'get-daily-ops',
  'list-ops-tasks',
  'save-ops-task',
  'delete-ops-task',
  'get-record-ops',
  'list-record-ops',
  'add-record-note',
  'delete-record-note',
  'save-record-ops',
  'save-ops-incident',
  'notify-customers',
  'set-purchases-open',
  'list-saved-views',
  'save-saved-view',
  'delete-saved-view',
  'search-audit-log',
  'get-dashboard-analytics',
  'search-platform-logs',
]);

const ENTITY_READ: Record<string, AdminPermission> = {
  order: 'admin.orders.read',
  invoice: 'admin.orders.read',
  service: 'admin.read',
  user: 'admin.users.read',
  ticket: 'admin.tickets.read',
  lead: 'admin.read',
  payment: 'admin.orders.read',
};
const ENTITY_WRITE: Record<string, AdminPermission[]> = {
  order: ['admin.orders.write', 'admin.tickets.write', 'admin.services.write'],
  invoice: ['admin.invoices.write'],
  service: ['admin.services.write', 'admin.tickets.write', 'admin.invoices.write'],
  user: ['admin.users.write', 'admin.tickets.write', 'admin.invoices.write'],
  ticket: ['admin.tickets.write'],
  lead: ['admin.invoices.write'],
  payment: ['admin.invoices.write'],
};

const ok = (body: Row): Result => ({ status: 200, body });
const fail = (error: string, status = 400): Result => ({ status, body: { error } });
const text = (v: unknown, max = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const uuid = (v: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
const pick = (v: unknown, allowed: string[], fallback: string) => (allowed.includes(String(v)) ? String(v) : fallback);
const email = (v: unknown) => {
  const s = text(v, 254).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '';
};
const adminHref = (v: unknown) => {
  const s = text(v, 400);
  return /^\/admin\/[^\s\\]*$/.test(s) ? s : '';
};
const portalHref = (v: unknown) => {
  const s = text(v, 400);
  return /^\/(?!\/)[^\s\\]*$/.test(s) ? s : '';
};

export function canWriteEntity(role: AdminRole, entity: string): boolean {
  return (ENTITY_WRITE[entity] || []).some((p) => hasAdminPermission(role, p));
}

export function cleanTags(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const out = list.map((t) => text(t, 32).toLowerCase().replace(/[^\p{L}\p{N} _.-]/gu, '')).filter(Boolean);
  return [...new Set(out)].slice(0, 12);
}

const TASK_STATUS = ['open', 'in_progress', 'blocked', 'done', 'cancelled'];
const PRIORITY = ['low', 'normal', 'high', 'urgent'];
const INCIDENT_STATUS = ['scheduled', 'investigating', 'identified', 'monitoring', 'resolved'];

async function dailyOps(role: AdminRole, days: number) {
  const can = (p: AdminPermission) => hasAdminPermission(role, p);
  const finance = can('admin.orders.read');
  const support = can('admin.tickets.read');
  const none = Promise.resolve([] as Row[]);
  const [renewals, receivables, failed, tickets, domains, health, tasks, incidents, staff, site] = await Promise.all([
    sql(`SELECT s.id, s.plan_name, s.hostname, s.domain, s.status, s.billing_cycle, s.user_id, s.order_id,
           COALESCE(s.next_renewal_at, s.renewal_date) AS renews_at,
           COALESCE(u.email, o.user_email) AS customer_email, o.total AS last_total
         FROM public.hosting_services s
         LEFT JOIN auth.users u ON u.id = s.user_id
         LEFT JOIN public.hosting_orders o ON o.id = s.order_id
         WHERE COALESCE(s.status, '') NOT IN ('cancelled', 'terminated', 'deleted', 'expired')
           AND COALESCE(s.next_renewal_at, s.renewal_date) <= now() + make_interval(days => $1::int)
         ORDER BY renews_at ASC LIMIT 300`, [days]),
    finance ? sql(`SELECT i.id, i.invoice_number, i.status, i.total, i.amount, i.due_date, i.created_at, i.order_id, i.user_id,
           COALESCE(u.email, o.user_email) AS customer_email, o.plan_name
         FROM public.hosting_invoices i
         LEFT JOIN auth.users u ON u.id = i.user_id
         LEFT JOIN public.hosting_orders o ON o.id = i.order_id
         WHERE i.status IN ('unpaid', 'pending', 'overdue', 'draft', 'sent')
         ORDER BY COALESCE(i.due_date, i.created_at) ASC LIMIT 300`) : none,
    finance ? sql(`SELECT o.id, o.plan_name, o.status, o.payment_status, o.total, o.created_at, o.user_id,
           COALESCE(o.user_email, u.email) AS customer_email
         FROM public.hosting_orders o LEFT JOIN auth.users u ON u.id = o.user_id
         WHERE o.status IN ('pending_payment', 'payment_failed', 'payment_cancelled', 'pending_verification')
           AND o.created_at >= now() - interval '90 days'
         ORDER BY o.created_at DESC LIMIT 500`) : none,
    support ? sql(`SELECT t.id, COALESCE(t.title, t.subject) AS subject, t.status, t.priority, t.assigned_to, t.created_at,
           t.first_response_at, t.resolved_at, COALESCE(t.user_email, u.email) AS customer_email
         FROM public.support_tickets t LEFT JOIN auth.users u ON u.id = t.user_id
         WHERE t.status IN ('open', 'in_progress', 'pending')
         ORDER BY t.created_at ASC LIMIT 200`) : none,
    sql(`SELECT * FROM (
           SELECT s.id, COALESCE(s.domain, s.hostname) AS domain, s.user_id, u.email AS customer_email,
             COALESCE(CASE WHEN s.specs_json->'registrar'->>'expires' ~ '^\\d{4}-\\d{2}-\\d{2}' THEN left(s.specs_json->'registrar'->>'expires', 10)::timestamptz END,
               s.next_renewal_at, s.renewal_date) AS expires_at,
             COALESCE(h.auto_renew, false) AS auto_renew,
             COALESCE(s.specs_json->'registrar'->>'status', s.status) AS status
           FROM public.hosting_services s
           LEFT JOIN auth.users u ON u.id = s.user_id
           LEFT JOIN LATERAL (SELECT auto_renew FROM public.hosting_subscriptions x WHERE x.service_id = s.id LIMIT 1) h ON true
           WHERE (s.plan_id LIKE 'domain-%' OR lower(COALESCE(s.tier, '')) = 'domain' OR s.plan_name ILIKE '%Domain Registration')
             AND COALESCE(s.status, '') NOT IN ('cancelled', 'canceled', 'terminated', 'deleted')
         ) d WHERE d.expires_at IS NOT NULL AND d.expires_at <= now() + make_interval(days => $1::int)
         ORDER BY d.expires_at ASC LIMIT 200`, [Math.max(days, 30)]),
    one(`SELECT
      (SELECT count(*) FROM public.orchestration_jobs WHERE state IN ('failed', 'dead_letter')) AS jobs_failed,
      (SELECT count(*) FROM public.orchestration_jobs WHERE state IN ('pending', 'running')) AS jobs_pending,
      (SELECT count(*) FROM public.mail_outbox WHERE status IN ('failed', 'dead')) AS mail_failed,
      (SELECT count(*) FROM public.mail_outbox WHERE status IN ('queued', 'sending', 'skipped')) AS mail_queued,
      (SELECT count(*) FROM public.hosting_services WHERE status IN ('provisioning', 'pending_provisioning', 'awaiting_credentials', 'awaiting_setup', 'awaiting_ip')) AS services_waiting,
      (SELECT count(*) FROM public.hosting_services WHERE status = 'suspended') AS services_suspended,
      (SELECT count(*) FROM public.infrastructure_nodes WHERE status IN ('offline', 'error', 'degraded', 'maintenance')) AS nodes_offline`),
    sql(`SELECT * FROM public.admin_ops_tasks
         WHERE status IN ('open', 'in_progress', 'blocked') OR updated_at >= now() - interval '14 days'
         ORDER BY (status IN ('done', 'cancelled')), due_at ASC NULLS LAST, created_at DESC LIMIT 300`),
    sql(`SELECT * FROM public.admin_ops_incidents
         WHERE status <> 'resolved' OR updated_at >= now() - interval '30 days'
         ORDER BY (status = 'resolved'), created_at DESC LIMIT 100`),
    sql(`SELECT email FROM public.admin_users WHERE is_active IS NOT FALSE AND email IS NOT NULL ORDER BY email LIMIT 100`),
    one(`SELECT new_customer_purchases_open FROM public.site_settings WHERE id = 1`),
  ]);
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(health || {})) counts[k] = Number(v) || 0;
  return {
    renewals: finance ? renewals : renewals.map(({ last_total: _t, ...r }) => r),
    receivables, failed, tickets, domains, health: counts, tasks, incidents,
    staff: staff.map((s) => String(s.email)),
    purchasesOpen: site?.new_customer_purchases_open !== false,
  };
}

async function audienceUsers(audience: string, payload: Row): Promise<string[]> {
  if (audience === 'user') {
    const id = text(payload.userId, 64);
    if (uuid(id)) return (await sql(`SELECT id FROM auth.users WHERE id = $1`, [id])).map((r) => String(r.id));
    const addr = email(payload.email);
    return addr ? (await sql(`SELECT id FROM auth.users WHERE lower(email) = $1`, [addr])).map((r) => String(r.id)) : [];
  }
  if (audience === 'active') {
    return (await sql(`SELECT DISTINCT user_id AS id FROM public.hosting_services WHERE status = 'active' AND user_id IS NOT NULL LIMIT 5000`)).map((r) => String(r.id));
  }
  if (audience === 'plan') {
    const plan = text(payload.plan, 200);
    if (!plan) return [];
    return (await sql(`SELECT DISTINCT user_id AS id FROM public.hosting_services WHERE plan_name = $1 AND status = 'active' AND user_id IS NOT NULL LIMIT 5000`, [plan])).map((r) => String(r.id));
  }
  if (audience === 'all') {
    return (await sql(`SELECT id FROM auth.users ORDER BY created_at DESC LIMIT 5000`)).map((r) => String(r.id));
  }
  return [];
}

async function insertNotifications(ids: string[], n: { type: string; title: string; message: string; severity: string; href: string; relatedType: string; relatedId: string | null }) {
  if (!ids.length) return 0;
  const rows = await sql(`INSERT INTO public.notifications (user_id, type, title, message, severity, href, related_type, related_id, read)
    SELECT u.id, $2, $3, $4, $5, $6, $7, $8, false FROM auth.users u WHERE u.id = ANY($1::uuid[]) RETURNING id`,
    [ids, n.type, n.title, n.message, n.severity, n.href || null, n.relatedType, n.relatedId]);
  return rows.length;
}

async function handle(ctx: Ctx): Promise<Result> {
  const { action, payload: p, user, role, log } = ctx;
  const me = String(user.email || '').toLowerCase();
  const writer = role !== 'readonly_admin' && role !== 'none';

  switch (action) {
    case 'get-daily-ops': {
      const days = Math.min(Math.max(Math.round(Number(p.days) || 14), 1), 90);
      return ok({ data: await dailyOps(role, days) });
    }

    case 'list-ops-tasks': {
      const rows = await sql(`SELECT * FROM public.admin_ops_tasks ORDER BY created_at DESC LIMIT 500`);
      return ok({ data: rows });
    }

    case 'save-ops-task': {
      if (!writer) return fail('Your role cannot change tasks', 403);
      const id = text(p.id, 64);
      if (id) {
        if (!uuid(id)) return fail('Unknown task');
        const cur = await one(`SELECT * FROM public.admin_ops_tasks WHERE id = $1`, [id]);
        if (!cur) return fail('Task not found', 404);
        const status = p.status !== undefined ? pick(p.status, TASK_STATUS, String(cur.status)) : String(cur.status);
        const done = status === 'done';
        const row = await one(`UPDATE public.admin_ops_tasks SET title = $2, detail = $3, status = $4, priority = $5, assignee_email = $6,
            due_at = $7, completed_by = $8, completed_at = $9, updated_at = now() WHERE id = $1 RETURNING *`, [
          id,
          p.title !== undefined ? text(p.title, 200) || cur.title : cur.title,
          p.detail !== undefined ? text(p.detail, 4000) : cur.detail,
          status,
          p.priority !== undefined ? pick(p.priority, PRIORITY, String(cur.priority)) : cur.priority,
          p.assignee_email !== undefined ? email(p.assignee_email) : cur.assignee_email,
          p.due_at !== undefined ? iso(p.due_at) : cur.due_at,
          done ? (cur.status === 'done' ? cur.completed_by : me) : '',
          done ? (cur.status === 'done' ? cur.completed_at : new Date().toISOString()) : null,
        ]);
        await log('ops_task_update', `Task "${String(cur.title)}" → ${status}`, { taskId: id, status });
        return ok({ data: row });
      }
      const title = text(p.title, 200);
      if (title.length < 3) return fail('Give the task a title');
      const entity = ENTITY_READ[String(p.entity)] ? String(p.entity) : '';
      const row = await one(`INSERT INTO public.admin_ops_tasks (title, detail, priority, assignee_email, due_at, entity, entity_id, href, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`, [
        title, text(p.detail, 4000), pick(p.priority, PRIORITY, 'normal'), email(p.assignee_email), iso(p.due_at),
        entity, entity ? text(p.entityId, 100) : '', adminHref(p.href), me,
      ]);
      await log('ops_task_create', `Task created: ${title}`, { taskId: row?.id, entity });
      return ok({ data: row });
    }

    case 'delete-ops-task': {
      if (!writer) return fail('Your role cannot change tasks', 403);
      if (!uuid(p.id)) return fail('Unknown task');
      const row = await one(`DELETE FROM public.admin_ops_tasks WHERE id = $1 AND ($2 OR created_by = $3) RETURNING title`, [p.id, role === 'master', me]);
      if (!row) return fail('Only the creator or a master admin can delete this task', 403);
      await log('ops_task_delete', `Task deleted: ${String(row.title)}`, { taskId: p.id });
      return ok({ ok: true });
    }

    case 'get-record-ops':
    case 'list-record-ops':
    case 'add-record-note':
    case 'delete-record-note':
    case 'save-record-ops': {
      const entity = String(p.entity || '');
      const readPerm = ENTITY_READ[entity];
      if (!readPerm) return fail('Unknown record type');
      if (!hasAdminPermission(role, readPerm)) return fail('Your role cannot view this record', 403);
      if (action === 'list-record-ops') {
        const rows = await sql(`SELECT entity_id, tags, owner_email, flagged FROM public.admin_ops_records
          WHERE entity = $1 AND (flagged OR owner_email <> '' OR cardinality(tags) > 0) LIMIT 5000`, [entity]);
        return ok({ data: rows });
      }
      const entityId = text(p.entityId, 100);
      if (!entityId) return fail('Record id required');
      if (action === 'get-record-ops') {
        const [notes, meta, tasks] = await Promise.all([
          sql(`SELECT id, body, author_email, created_at FROM public.admin_ops_notes WHERE entity = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT 100`, [entity, entityId]),
          one(`SELECT tags, owner_email, flagged, updated_by, updated_at FROM public.admin_ops_records WHERE entity = $1 AND entity_id = $2`, [entity, entityId]),
          sql(`SELECT * FROM public.admin_ops_tasks WHERE entity = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT 20`, [entity, entityId]),
        ]);
        return ok({ data: { notes, meta: meta || { tags: [], owner_email: '', flagged: false }, tasks, canWrite: canWriteEntity(role, entity), canTask: writer } });
      }
      if (!canWriteEntity(role, entity)) return fail('Your role cannot edit notes on this record', 403);
      if (action === 'add-record-note') {
        const body = text(p.body, 4000);
        if (!body) return fail('Write a note first');
        const row = await one(`INSERT INTO public.admin_ops_notes (entity, entity_id, body, author_id, author_email) VALUES ($1, $2, $3, $4, $5)
          RETURNING id, body, author_email, created_at`, [entity, entityId, body, user.id, me]);
        await log('record_note', `Note added to ${entity} ${entityId.slice(0, 8)}`, { entity, entityId });
        return ok({ data: row });
      }
      if (action === 'delete-record-note') {
        if (!uuid(p.id)) return fail('Unknown note');
        const row = await one(`DELETE FROM public.admin_ops_notes WHERE id = $1 AND entity = $2 AND entity_id = $3 AND ($4 OR author_id = $5) RETURNING id`,
          [p.id, entity, entityId, role === 'master', user.id]);
        if (!row) return fail('Only the author or a master admin can delete this note', 403);
        await log('record_note_delete', `Note removed from ${entity} ${entityId.slice(0, 8)}`, { entity, entityId });
        return ok({ ok: true });
      }
      const tags = cleanTags(p.tags);
      const owner = email(p.owner_email);
      const flagged = p.flagged === true;
      const row = await one(`INSERT INTO public.admin_ops_records (entity, entity_id, tags, owner_email, flagged, updated_by)
        VALUES ($1, $2, $3::text[], $4, $5, $6)
        ON CONFLICT (entity, entity_id) DO UPDATE SET tags = EXCLUDED.tags, owner_email = EXCLUDED.owner_email,
          flagged = EXCLUDED.flagged, updated_by = EXCLUDED.updated_by, updated_at = now()
        RETURNING tags, owner_email, flagged, updated_by, updated_at`, [entity, entityId, tags, owner, flagged, me]);
      await log('record_ops', `Updated ${entity} ${entityId.slice(0, 8)} tags/owner`, { entity, entityId, tags, owner, flagged });
      return ok({ data: row });
    }

    case 'save-ops-incident': {
      const id = text(p.id, 64);
      if (id) {
        if (!uuid(id)) return fail('Unknown incident');
        const cur = await one(`SELECT * FROM public.admin_ops_incidents WHERE id = $1`, [id]);
        if (!cur) return fail('Incident not found', 404);
        const status = pick(p.status, INCIDENT_STATUS, String(cur.status));
        let notified = 0;
        if (p.notify === true && cur.audience !== 'internal') {
          const message = text(p.update, 1000) || `Status is now ${status}.`;
          const ids = await audienceUsers(String(cur.audience), {});
          notified = await insertNotifications(ids, {
            type: 'system', title: `${String(cur.title)} — ${status}`, message,
            severity: status === 'resolved' ? 'success' : 'warn', href: '', relatedType: 'incident', relatedId: id,
          });
        }
        const row = await one(`UPDATE public.admin_ops_incidents SET status = $2, resolved_at = CASE WHEN $2 = 'resolved' THEN now() ELSE NULL END,
          notified_count = notified_count + $3, updated_at = now() WHERE id = $1 RETURNING *`, [id, status, notified]);
        await log('ops_incident_update', `Incident "${String(cur.title)}" → ${status}`, { incidentId: id, status, notified });
        return ok({ data: row, notified });
      }
      const title = text(p.title, 160);
      const body = text(p.body, 2000);
      if (title.length < 4 || body.length < 8) return fail('Add a title and a short description');
      const kind = pick(p.kind, ['incident', 'maintenance', 'announcement'], 'incident');
      const severity = pick(p.severity, ['info', 'minor', 'major', 'critical'], 'minor');
      const audience = pick(p.audience, ['internal', 'active', 'all'], 'internal');
      const status = kind === 'maintenance' ? 'scheduled' : 'investigating';
      const starts = iso(p.starts_at);
      const ends = iso(p.ends_at);
      if (starts && ends && ends < starts) return fail('End time must be after the start time');
      const row = await one(`INSERT INTO public.admin_ops_incidents (title, body, kind, severity, status, starts_at, ends_at, audience, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`, [title, body, kind, severity, status, starts, ends, audience, me]);
      let notified = 0;
      if (audience !== 'internal' && row) {
        notified = await insertNotifications(await audienceUsers(audience, {}), {
          type: 'system', title, message: body,
          severity: severity === 'critical' || severity === 'major' ? 'error' : severity === 'minor' ? 'warn' : 'info',
          href: '', relatedType: 'incident', relatedId: String(row.id),
        });
        await sql(`UPDATE public.admin_ops_incidents SET notified_count = $2 WHERE id = $1`, [row.id, notified]);
        row.notified_count = notified;
      }
      await log('ops_incident_create', `${kind} opened: ${title}`, { incidentId: row?.id, audience, notified });
      return ok({ data: row, notified });
    }

    case 'notify-customers': {
      const title = text(p.title, 160);
      const message = text(p.message, 2000);
      if (title.length < 3 || message.length < 5) return fail('Add a title and a message');
      const audience = pick(p.audience, ['user', 'active', 'plan', 'all'], 'user');
      if (audience !== 'user' && !hasAdminPermission(role, 'admin.site_settings')) return fail('Only a master admin can notify groups', 403);
      const ids = await audienceUsers(audience, p);
      if (!ids.length) return fail('No customers match that audience');
      const count = await insertNotifications(ids, {
        type: pick(p.type, ['system', 'billing', 'security', 'support'], 'system'),
        title, message, severity: pick(p.severity, ['info', 'success', 'warn', 'error'], 'info'),
        href: portalHref(p.href), relatedType: 'staff_notice', relatedId: null,
      });
      await log('customer_notice', `Portal notice "${title}" sent to ${count} customer(s)`, { audience, count, userId: audience === 'user' ? ids[0] : undefined });
      return ok({ ok: true, count });
    }

    case 'set-purchases-open': {
      if (typeof p.open !== 'boolean') return fail('Choose open or paused');
      const reason = text(p.reason, 300);
      if (!p.open && reason.length < 5) return fail('Give a reason for pausing purchases');
      await sql(`INSERT INTO public.site_settings (id, new_customer_purchases_open) VALUES (1, $1)
        ON CONFLICT (id) DO UPDATE SET new_customer_purchases_open = EXCLUDED.new_customer_purchases_open, updated_at = now()`, [p.open]);
      await log('purchases_switch', p.open ? 'New customer purchases opened' : `New customer purchases paused: ${reason}`, { open: p.open, reason });
      return ok({ ok: true, open: p.open });
    }

    case 'list-saved-views': {
      const rows = await sql(`SELECT id, name, state FROM public.admin_ops_views WHERE owner_id = $1 AND desk = $2 ORDER BY name LIMIT 50`, [user.id, text(p.desk, 40)]);
      return ok({ data: rows });
    }

    case 'save-saved-view': {
      const desk = text(p.desk, 40);
      const name = text(p.name, 60);
      if (!desk || !name) return fail('Name this view');
      const raw = (p.state && typeof p.state === 'object' ? p.state : {}) as Row;
      const state = { filters: normalizeFilters(raw.filters), q: text(raw.q, 200), status: text(raw.status, 60) };
      const count = await one(`SELECT count(*) AS n FROM public.admin_ops_views WHERE owner_id = $1 AND desk = $2`, [user.id, desk]);
      if (Number(count?.n) >= 50) return fail('You have reached the saved view limit for this desk');
      const row = await one(`INSERT INTO public.admin_ops_views (owner_id, desk, name, state) VALUES ($1, $2, $3, $4::jsonb)
        ON CONFLICT (owner_id, desk, name) DO UPDATE SET state = EXCLUDED.state RETURNING id, name, state`, [user.id, desk, name, JSON.stringify(state)]);
      return ok({ data: row });
    }

    case 'delete-saved-view': {
      if (!uuid(p.id)) return fail('Unknown view');
      await sql(`DELETE FROM public.admin_ops_views WHERE id = $1 AND owner_id = $2`, [p.id, user.id]);
      return ok({ ok: true });
    }

    case 'get-dashboard-analytics': {
      const { loadDashboardAnalytics } = await import('@/lib/admin/dashboardAnalytics');
      return ok({ data: await loadDashboardAnalytics(p, role) });
    }

    case 'search-platform-logs': {
      const { searchPlatformLogs } = await import('@/lib/admin/platformLogs');
      const data = await searchPlatformLogs(p, role);
      return data ? ok({ data }) : fail('Your role cannot view this log', 403);
    }

    case 'search-audit-log': {
      const where: string[] = [];
      const args: unknown[] = [];
      const add = (clause: string, v: unknown) => { args.push(v); where.push(clause.replace('?', `$${args.length}`)); };
      const q = text(p.q, 120);
      if (q) {
        args.push(`%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
        const n = `$${args.length}`;
        where.push(`(description ILIKE ${n} OR admin_email ILIKE ${n} OR type ILIKE ${n} OR metadata::text ILIKE ${n})`);
      }
      if (text(p.type)) add('type = ?', text(p.type));
      if (text(p.actor)) add('admin_email = ?', text(p.actor));
      if (iso(p.from)) add('created_at >= ?', iso(p.from));
      if (iso(p.to)) add('created_at <= ?', iso(p.to));
      const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const limit = Math.min(Math.max(Math.round(Number(p.limit) || 50), 1), 1000);
      const offset = Math.max(Math.round(Number(p.offset) || 0), 0);
      const dir = p.dir === 'asc' ? 'ASC' : 'DESC';
      const [rows, total, types, actors] = await Promise.all([
        sql(`SELECT id, admin_email, type, description, metadata, created_at FROM public.admin_activity_log ${clause}
          ORDER BY created_at ${dir} LIMIT ${limit} OFFSET ${offset}`, args),
        one(`SELECT count(*) AS n FROM public.admin_activity_log ${clause}`, args),
        sql(`SELECT type AS v, count(*) AS n FROM public.admin_activity_log WHERE type IS NOT NULL GROUP BY type ORDER BY n DESC LIMIT 200`),
        sql(`SELECT admin_email AS v, count(*) AS n FROM public.admin_activity_log WHERE admin_email IS NOT NULL GROUP BY admin_email ORDER BY n DESC LIMIT 100`),
      ]);
      const shape = (r: Row) => ({ value: String(r.v), count: Number(r.n) });
      return ok({ data: rows, total: Number(total?.n) || 0, types: types.map(shape), actors: actors.map(shape) });
    }
  }
  return fail('Unknown action');
}

export async function dispatchOpsAction(ctx: Ctx): Promise<Result> {
  try {
    return await handle(ctx);
  } catch (err) {
    console.error('[admin-ops]', ctx.action, (err as Error)?.message);
    return fail('Operations data is unavailable right now. Try again shortly.', 503);
  }
}
