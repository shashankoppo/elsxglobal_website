'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { BulkBar, DeskPager, DeskToolbar, SelectAll, btn, btnPrimary, ctl, opsCall, runEach, useDesk, useSelection } from './desk-kit';
import { relativeTime, toTime, type Row } from '@/lib/admin/deskFilters';
import { canPerformAdminAction, type AdminRole } from '@/lib/billing/adminPrivilege';
import { computeSlaClock, formatSlaBadge } from '@/lib/support/sla';

type Task = {
  id: string; title: string; detail: string; status: string; priority: string; assignee_email: string;
  due_at: string | null; href: string; created_by: string; created_at: string; completed_by: string;
};
type Incident = {
  id: string; title: string; body: string; kind: string; severity: string; status: string;
  starts_at: string | null; ends_at: string | null; audience: string; notified_count: number; created_by: string; created_at: string;
};
type Data = {
  renewals: Row[]; receivables: Row[]; failed: Row[]; tickets: Row[]; domains: Row[];
  health: Record<string, number>; tasks: Task[]; incidents: Incident[]; staff: string[]; purchasesOpen: boolean;
};

const TABS = [
  ['tasks', 'Tasks'], ['renewals', 'Renewals'], ['collections', 'Collections'], ['payments', 'Unpaid orders'],
  ['support', 'Support'], ['domains', 'Domains'], ['incidents', 'Incidents'], ['controls', 'Jobs & controls'],
] as const;
type TabId = (typeof TABS)[number][0];

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const money = (v: unknown) => `₹${(Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const date = (v: unknown) => (v ? new Date(s(v)).toLocaleDateString('en-IN') : '—');
const DAY = 86_400_000;

function summarize(data: Record<string, unknown>) {
  return Object.entries(data).filter(([k, v]) => k !== 'ok' && (typeof v === 'number' || typeof v === 'boolean'))
    .slice(0, 6).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(' · ');
}

function Due({ at }: { at: unknown }) {
  const left = toTime(at) - Date.now();
  return (
    <span className={left < 0 ? 'text-red-500' : left < 3 * DAY ? 'text-amber-500' : 'text-muted-foreground'}>
      {date(at)} <span className="text-[10.5px]">({relativeTime(at)})</span>
    </span>
  );
}

function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: boolean }) {
  if (empty) return <div className="rounded-lg border border-dashed border-border p-10 text-center text-[13px] text-muted-foreground">Nothing here right now.</div>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-[12.5px]">
        <thead><tr className="border-b border-border bg-muted/20 text-[10.5px] uppercase tracking-wider text-muted-foreground">
          {head.map((h, i) => <th key={i} className="px-3 py-2 font-medium">{h}</th>)}
        </tr></thead>
        <tbody className="[&_td]:px-3 [&_td]:py-2 [&_tr]:border-b [&_tr]:border-border/30">{children}</tbody>
      </table>
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div><h2 className="text-[14px] font-semibold">{title}</h2>{hint ? <p className="mt-0.5 text-[12px] text-muted-foreground">{hint}</p> : null}</div>
      {children}
    </section>
  );
}

export function DailyOpsDesk({ role, me, showToast }: { role: AdminRole; me: string; showToast: (t: 'success' | 'error', m: string) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(14);
  const [tab, setTab] = useState<TabId>('tasks');
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [link, setLink] = useState('');
  const can = (a: string) => canPerformAdminAction(role, a);
  const writer = role !== 'readonly_admin' && role !== 'none';

  const load = useCallback(async () => {
    setLoading(true);
    const r = await opsCall<{ data?: Data }>('get-daily-ops', { days });
    if (r.ok && r.data.data) { setData(r.data.data); setError(''); } else setError(r.error || 'Could not load daily operations');
    setLoading(false);
  }, [days]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (TABS.some(([id]) => id === t)) setTab(t as TabId);
  }, []);

  const act = async (key: string, action: string, payload: Record<string, unknown>, success: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return false;
    setBusy(key);
    const r = await opsCall<Record<string, unknown>>(action, payload);
    setBusy('');
    if (!r.ok) { showToast('error', r.error); return false; }
    const extra = summarize(r.data);
    showToast('success', typeof r.data.message === 'string' ? r.data.message : extra ? `${success} · ${extra}` : success);
    if (typeof r.data.shortUrl === 'string') setLink(r.data.shortUrl);
    await load();
    return true;
  };

  const followUp = (title: string, entity: string, entityId: string, href: string) =>
    act(`task-${entityId}`, 'save-ops-task', { title, entity, entityId, href, assignee_email: me, due_at: new Date(Date.now() + DAY).toISOString() }, 'Follow-up added');

  const q = query.trim().toLowerCase();
  const match = (r: Row, keys: string[]) => !q || keys.some((k) => s(r[k]).toLowerCase().includes(q));
  const sel = useSelection();

  const switchTab = (id: TabId) => { setTab(id); setQuery(''); setStatus('all'); sel.clear(); };

  const tasks = (data?.tasks || []).filter((t) => match(t, ['title', 'detail', 'assignee_email']) && (status === 'all' || t.status === status));
  const taskDesk = useDesk(tasks, {
    local: true, desk: 'ops-tasks',
    source: data?.tasks || [],
    facets: [
      {
        key: 'who', label: 'Assignee', value: (t) => t.assignee_email,
        options: [{ value: me, label: 'Me' }, { value: '__none', label: 'Unassigned' }, ...(data?.staff || []).filter((e) => e !== me).map((e) => ({ value: e, label: e }))],
        match: (t, v) => (v === '__none' ? !t.assignee_email : t.assignee_email === v),
      },
      {
        key: 'when', label: 'Due', value: (t) => t.due_at,
        options: [{ value: 'overdue', label: 'Overdue' }, { value: 'today', label: 'Due within 24h' }, { value: 'open', label: 'Still open' }],
        match: (t, v) => {
          if (['done', 'cancelled'].includes(t.status)) return false;
          if (v === 'open') return true;
          const left = toTime(t.due_at) - Date.now();
          return v === 'overdue' ? left < 0 : left >= 0 && left <= DAY;
        },
      },
      { key: 'priority', label: 'Priority', value: (t) => t.priority },
    ],
    sorts: [
      { key: 'due', label: 'Due date', value: (t) => toTime(t.due_at), dir: 'asc' },
      { key: 'created', label: 'Created', value: (t) => toTime(t.created_at) },
      { key: 'priority', label: 'Priority', value: (t) => ['low', 'normal', 'high', 'urgent'].indexOf(t.priority) },
    ],
    columns: [
      { label: 'Task', value: (t) => t.title }, { label: 'Status', value: (t) => t.status }, { label: 'Priority', value: (t) => t.priority },
      { label: 'Assignee', value: (t) => t.assignee_email }, { label: 'Due', value: (t) => t.due_at }, { label: 'Created by', value: (t) => t.created_by },
    ],
  });

  const renewals = (data?.renewals || []).filter((r) => match(r, ['plan_name', 'hostname', 'domain', 'customer_email', 'id']) && (status === 'all' || r.status === status));
  const renewalDesk = useDesk(renewals, {
    local: true, desk: 'ops-renewals',
    facets: [
      { key: 'plan', label: 'Plan', value: (r) => r.plan_name },
      { key: 'cycle', label: 'Cycle', value: (r) => r.billing_cycle },
      { key: 'due', label: 'Due', value: (r) => r.renews_at, options: [{ value: 'past', label: 'Overdue' }, { value: 'soon', label: 'Upcoming' }], match: (r, v) => (toTime(r.renews_at) < Date.now()) === (v === 'past') },
    ],
    sorts: [{ key: 'due', label: 'Renewal date', value: (r) => toTime(r.renews_at), dir: 'asc' }, { key: 'value', label: 'Last order value', value: (r) => Number(r.last_total) || 0 }],
    columns: [
      { label: 'Service', value: (r) => r.id }, { label: 'Plan', value: (r) => r.plan_name }, { label: 'Host', value: (r) => r.hostname || r.domain },
      { label: 'Customer', value: (r) => r.customer_email }, { label: 'Status', value: (r) => r.status }, { label: 'Renews', value: (r) => r.renews_at },
    ],
  });

  const invoices = (data?.receivables || []).filter((r) => match(r, ['invoice_number', 'customer_email', 'plan_name', 'id']) && (status === 'all' || r.status === status));
  const invDesk = useDesk(invoices, {
    local: true, desk: 'ops-collections',
    amount: (r) => r.total ?? r.amount,
    amountLabel: 'Outstanding',
    facets: [{
      key: 'age', label: 'Aging', value: (r) => r.due_date,
      options: [{ value: 'late', label: 'Overdue' }, { value: '30', label: '30+ days late' }, { value: 'current', label: 'Not due yet' }],
      match: (r, v) => { const late = Date.now() - toTime(r.due_date || r.created_at); return v === 'current' ? late <= 0 : v === '30' ? late > 30 * DAY : late > 0; },
    }],
    sorts: [{ key: 'due', label: 'Due date', value: (r) => toTime(r.due_date || r.created_at), dir: 'asc' }, { key: 'amount', label: 'Amount', value: (r) => Number(r.total ?? r.amount) || 0 }],
    columns: [
      { label: 'Invoice', value: (r) => r.invoice_number || r.id }, { label: 'Customer', value: (r) => r.customer_email },
      { label: 'Amount', value: (r) => r.total ?? r.amount }, { label: 'Status', value: (r) => r.status }, { label: 'Due', value: (r) => r.due_date },
    ],
  });

  const failed = (data?.failed || []).filter((r) => match(r, ['plan_name', 'customer_email', 'id']) && (status === 'all' || r.status === status));
  const payDesk = useDesk(failed, {
    local: true, desk: 'ops-payments', date: (r) => r.created_at, dateLabel: 'Created', amount: (r) => r.total, amountLabel: 'Value',
    facets: [{ key: 'plan', label: 'Plan', value: (r) => r.plan_name }],
    sorts: [{ key: 'created', label: 'Created', value: (r) => toTime(r.created_at) }, { key: 'total', label: 'Value', value: (r) => Number(r.total) || 0 }],
    columns: [{ label: 'Order', value: (r) => r.id }, { label: 'Plan', value: (r) => r.plan_name }, { label: 'Customer', value: (r) => r.customer_email }, { label: 'Total', value: (r) => r.total }, { label: 'Status', value: (r) => r.status }, { label: 'Created', value: (r) => r.created_at }],
  });

  const sla = (t: Row) => computeSlaClock({ priority: s(t.priority), created_at: s(t.created_at), first_response_at: (t.first_response_at as string) || null, resolved_at: (t.resolved_at as string) || null });
  const tickets = (data?.tickets || []).filter((r) => match(r, ['subject', 'customer_email', 'assigned_to', 'id']) && (status === 'all' || r.status === status));
  const ticketDesk = useDesk(tickets, {
    local: true, desk: 'ops-support',
    facets: [
      { key: 'priority', label: 'Priority', value: (r) => r.priority },
      { key: 'state', label: 'Attention', value: (r) => r.assigned_to, options: [{ value: 'none', label: 'Unassigned' }, { value: 'sla', label: 'SLA breached' }, { value: 'mine', label: 'Mine' }],
        match: (r, v) => (v === 'none' ? !r.assigned_to : v === 'mine' ? r.assigned_to === me : Boolean(sla(r).firstResponseBreached)) },
    ],
    sorts: [{ key: 'age', label: 'Oldest', value: (r) => toTime(r.created_at), dir: 'asc' }],
  });

  const domains = (data?.domains || []).filter((r) => match(r, ['domain', 'customer_email']) && (status === 'all' || r.status === status));
  const domainDesk = useDesk(domains, {
    local: true, desk: 'ops-domains',
    facets: [{ key: 'auto', label: 'Auto-renew', value: (r) => (r.auto_renew ? 'on' : 'off'), options: [{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }] }],
    sorts: [{ key: 'exp', label: 'Expiry', value: (r) => toTime(r.expires_at), dir: 'asc' }, { key: 'name', label: 'Domain', value: (r) => r.domain, dir: 'asc' }],
    columns: [{ label: 'Domain', value: (r) => r.domain }, { label: 'Customer', value: (r) => r.customer_email }, { label: 'Expires', value: (r) => r.expires_at }, { label: 'Auto-renew', value: (r) => (r.auto_renew ? 'on' : 'off') }, { label: 'Status', value: (r) => r.status }],
  });

  const bulk = async (label: string, action: string, payload: (id: string) => Record<string, unknown>) => {
    if (!window.confirm(`${label} for ${sel.ids.length} item(s)?`)) return;
    setBusy('bulk');
    const r = await runEach(sel.ids, async (id) => (await opsCall(action, payload(id))).ok);
    setBusy('');
    showToast(r.failed ? 'error' : 'success', `${label}: ${r.done} done${r.failed ? `, ${r.failed} failed` : ''}`);
    sel.clear();
    await load();
  };

  if (!data) {
    return error ? (
      <div role="alert" className="flex items-center justify-between rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-[13px] text-red-500">
        {error}<button type="button" className="underline" onClick={() => void load()}>Retry</button>
      </div>
    ) : <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  }

  const openTasks = data.tasks.filter((t) => !['done', 'cancelled'].includes(t.status));
  const liveIncidents = data.incidents.filter((i) => i.status !== 'resolved');
  const counts: Partial<Record<TabId, number>> = {
    tasks: openTasks.length, renewals: data.renewals.length, collections: data.receivables.length, payments: data.failed.length,
    support: data.tickets.length, domains: data.domains.length, incidents: liveIncidents.length,
  };
  const visibleTabs = TABS.filter(([id]) => (id === 'collections' || id === 'payments' ? can('get-invoices') : id === 'support' ? can('get-tickets') : true));
  const tb = { query, onQuery: setQuery, status, onStatus: setStatus };
  const statusesOf = (rows: Row[]) => [...new Set(rows.map((r) => s(r.status)).filter(Boolean))];
  const check = (id: string) => <input type="checkbox" aria-label="Select row" checked={sel.has(id)} onChange={() => sel.toggle(id)} />;
  const all = (rows: Array<{ id?: unknown }>) => <SelectAll all={rows.map((r) => s(r.id))} ids={sel.ids} onChange={sel.set} />;
  const extend = (id: string) => {
    const r = data.renewals.find((x) => s(x.id) === id);
    const next = new Date(Math.max(Date.now(), toTime(r?.renews_at) || 0) + 7 * DAY).toISOString();
    return { serviceId: id, renewal_date: next, next_renewal_at: next };
  };

  const health = [
    { label: 'Services waiting', n: data.health.services_waiting, href: '/admin/services/' },
    { label: 'Suspended services', n: data.health.services_suspended, href: '/admin/services/?status=suspended' },
    { label: 'Failed jobs', n: data.health.jobs_failed, href: '/admin/orchestration/' },
    { label: 'Queued jobs', n: data.health.jobs_pending, href: '/admin/orchestration/' },
    { label: 'Failed mail', n: data.health.mail_failed, href: '/admin/emails/' },
    { label: 'Queued mail', n: data.health.mail_queued, href: '/admin/emails/' },
    { label: 'Nodes offline', n: data.health.nodes_offline, href: '/admin/settings-nodes/' },
  ];

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Daily operations"
        description="The work your team needs to clear today: tasks, renewals, collections, support, and incidents."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Daily operations' }]}
        metrics={[
          { label: 'Open tasks', value: openTasks.length },
          { label: 'Overdue tasks', value: openTasks.filter((t) => toTime(t.due_at) < Date.now()).length, tone: 'bad' },
          { label: 'Renewals due', value: data.renewals.length, tone: 'warn' },
          { label: 'Outstanding', value: money(data.receivables.reduce((a, r) => a + (Number(r.total ?? r.amount) || 0), 0)) },
          { label: 'Active incidents', value: liveIncidents.length, tone: liveIncidents.length ? 'bad' : 'good' },
        ]}
        actions={
          <div className="flex gap-2">
            <select aria-label="Renewal window" value={days} onChange={(e) => setDays(Number(e.target.value))} className={ctl}>
              {[3, 7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>Next {d} days</option>)}
            </select>
            <button type="button" className={btn} onClick={() => void load()}><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
          </div>
        }
      />
      {error ? <p role="alert" className="text-[12.5px] text-red-500">{error}</p> : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {health.map((h) => (
          <Link key={h.label} href={h.href} className="rounded-lg border border-border px-3 py-2 hover:border-primary/50">
            <p className="text-[11px] text-muted-foreground">{h.label}</p>
            <p className={`text-lg font-semibold tabular-nums ${h.n ? 'text-amber-500' : ''}`}>{h.n || 0}</p>
          </Link>
        ))}
      </div>

      <div role="tablist" className="flex flex-wrap gap-1">
        {visibleTabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => switchTab(id)}
            className={`rounded-md px-3 py-1.5 text-[12.5px] font-medium ${tab === id ? 'bg-primary text-primary-foreground' : 'bg-muted/50 text-muted-foreground hover:text-foreground'}`}>
            {label}{counts[id] ? <span className="ml-1.5 tabular-nums opacity-80">{counts[id]}</span> : null}
          </button>
        ))}
      </div>

      {link ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12.5px]">
          Payment link: <a href={link} target="_blank" rel="noreferrer" className="underline">{link}</a>
          <button type="button" className={`${btn} h-7`} onClick={() => { void navigator.clipboard?.writeText(link); showToast('success', 'Link copied'); }}>Copy</button>
          <button type="button" className="ml-auto underline" onClick={() => setLink('')}>Dismiss</button>
        </div>
      ) : null}

      {tab === 'tasks' ? (
        <div className="space-y-3">
          {writer ? <TaskForm staff={data.staff} me={me} busy={busy === 'new-task'} onSave={(p) => act('new-task', 'save-ops-task', p, 'Task added')} /> : null}
          <DeskToolbar desk={taskDesk} {...tb} placeholder="Search tasks" statuses={['open', 'in_progress', 'blocked', 'done', 'cancelled']}
            presets={[{ label: 'All' }, { label: 'Open', filters: { facets: { when: 'open' } } }, { label: 'Mine', filters: { facets: { who: me, when: 'open' } } }, { label: 'Overdue', filters: { facets: { when: 'overdue' } } }]} />
          <BulkBar count={sel.ids.length} onClear={sel.clear} busy={busy === 'bulk'}>
            <button type="button" className={btn} onClick={() => void bulk('Complete', 'save-ops-task', (id) => ({ id, status: 'done' }))}>Mark done</button>
            <button type="button" className={btn} onClick={() => void bulk('Assign to me', 'save-ops-task', (id) => ({ id, assignee_email: me }))}>Assign to me</button>
          </BulkBar>
          <Table empty={!taskDesk.filtered.length} head={[writer ? all(taskDesk.visible) : '', 'Task', 'Priority', 'Assignee', 'Due', 'Status', '']}>
            {taskDesk.visible.map((t) => (
              <tr key={t.id}>
                <td>{writer ? check(t.id) : null}</td>
                <td>
                  <p className={`font-medium ${t.status === 'done' ? 'line-through opacity-60' : ''}`}>{t.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {t.detail ? `${t.detail} · ` : ''}by {t.created_by}{t.completed_by ? ` · done by ${t.completed_by}` : ''}
                    {t.href ? <> · <Link href={t.href} className="text-primary underline">Open record</Link></> : null}
                  </p>
                </td>
                <td>
                  <select aria-label="Priority" disabled={!writer} value={t.priority} className={`${ctl} h-7`} onChange={(e) => void act(t.id, 'save-ops-task', { id: t.id, priority: e.target.value }, 'Priority updated')}>
                    {['low', 'normal', 'high', 'urgent'].map((p) => <option key={p}>{p}</option>)}
                  </select>
                </td>
                <td>
                  <select aria-label="Assignee" disabled={!writer} value={t.assignee_email} className={`${ctl} h-7 max-w-[180px]`} onChange={(e) => void act(t.id, 'save-ops-task', { id: t.id, assignee_email: e.target.value }, 'Assignee updated')}>
                    <option value="">Unassigned</option>
                    {[...new Set([me, t.assignee_email, ...data.staff].filter(Boolean))].map((e) => <option key={e}>{e}</option>)}
                  </select>
                </td>
                <td className="whitespace-nowrap">{t.due_at ? (['done', 'cancelled'].includes(t.status) ? date(t.due_at) : <Due at={t.due_at} />) : '—'}</td>
                <td>
                  <select aria-label="Status" disabled={!writer} value={t.status} className={`${ctl} h-7`} onChange={(e) => void act(t.id, 'save-ops-task', { id: t.id, status: e.target.value }, 'Task updated')}>
                    {['open', 'in_progress', 'blocked', 'done', 'cancelled'].map((p) => <option key={p} value={p}>{p.replace('_', ' ')}</option>)}
                  </select>
                </td>
                <td>{writer && (role === 'master' || t.created_by === me.toLowerCase()) ? (
                  <button type="button" aria-label={`Delete ${t.title}`} className="text-muted-foreground hover:text-red-500" onClick={() => void act(t.id, 'delete-ops-task', { id: t.id }, 'Task deleted', 'Delete this task?')}><Trash2 className="h-3.5 w-3.5" /></button>
                ) : null}</td>
              </tr>
            ))}
          </Table>
          <DeskPager desk={taskDesk} />
        </div>
      ) : null}

      {tab === 'renewals' ? (
        <div className="space-y-3">
          <DeskToolbar desk={renewalDesk} {...tb} placeholder="Search plan, host, or customer" statuses={statusesOf(data.renewals)}
            presets={[{ label: 'All' }, { label: 'Overdue', filters: { facets: { due: 'past' } } }, { label: 'Upcoming', filters: { facets: { due: 'soon' } } }]} />
          <BulkBar count={sel.ids.length} onClear={sel.clear} busy={busy === 'bulk'}>
            <button type="button" className={btn} onClick={() => void bulk('Extend 7 days', 'update-service', extend)}>Extend 7 days</button>
            {can('admin-service-power') ? <button type="button" className={btn} onClick={() => void bulk('Suspend', 'admin-service-power', (id) => ({ serviceId: id, command: 'suspend' }))}>Suspend</button> : null}
          </BulkBar>
          <Table empty={!renewalDesk.filtered.length} head={[can('update-service') ? all(renewalDesk.visible) : '', 'Service', 'Customer', 'Renews', 'Last order', 'Status', 'Actions']}>
            {renewalDesk.visible.map((r) => {
              const id = s(r.id);
              const href = `/admin/services/?q=${encodeURIComponent(id)}`;
              return (
                <tr key={id}>
                  <td>{can('update-service') ? check(id) : null}</td>
                  <td><Link href={href} className="font-medium hover:underline">{s(r.plan_name)}</Link><p className="font-mono text-[11px] text-muted-foreground">{s(r.hostname || r.domain)}</p></td>
                  <td>{s(r.customer_email) || '—'}</td>
                  <td className="whitespace-nowrap"><Due at={r.renews_at} /></td>
                  <td>{r.last_total != null ? money(r.last_total) : '—'}</td>
                  <td className="capitalize">{s(r.status).replace(/_/g, ' ')}</td>
                  <td><div className="flex flex-wrap gap-1">
                    {can('update-service') ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(id, 'update-service', extend(id), 'Renewal extended', 'Extend this renewal by 7 days?')}>+7 days</button> : null}
                    {can('notify-customers') && r.user_id ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(id, 'notify-customers', { audience: 'user', userId: r.user_id, type: 'billing', severity: 'warn', title: `Renewal due for ${s(r.plan_name)}`, message: `Your service ${s(r.hostname || r.domain || r.plan_name)} renews on ${date(r.renews_at)}.`, href: `/portal/service/${id}/` }, 'Reminder sent', 'Send a renewal reminder to the customer portal?')}>Remind</button> : null}
                    {writer ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void followUp(`Follow up renewal: ${s(r.plan_name)} (${s(r.customer_email) || id.slice(0, 8)})`, 'service', id, href)}>Follow up</button> : null}
                  </div></td>
                </tr>
              );
            })}
          </Table>
          <DeskPager desk={renewalDesk} />
        </div>
      ) : null}

      {tab === 'collections' ? (
        <div className="space-y-3">
          <DeskToolbar desk={invDesk} {...tb} placeholder="Search invoice or customer" statuses={statusesOf(data.receivables)}
            presets={[{ label: 'All' }, { label: 'Overdue', filters: { facets: { age: 'late' } } }, { label: '30+ days', filters: { facets: { age: '30' } } }, { label: 'Largest', filters: { sort: 'amount' } }]} />
          <BulkBar count={sel.ids.length} onClear={sel.clear} busy={busy === 'bulk'}>
            <button type="button" className={btn} onClick={() => void bulk('Collect', 'collect-invoice', (id) => ({ invoiceId: id }))}>Collect</button>
            <button type="button" className={btn} onClick={() => void bulk('Email invoice', 'send-invoice-copy', (id) => ({ invoiceId: id }))}>Email invoices</button>
            <button type="button" className={btn} onClick={() => void bulk('Mark overdue', 'update-invoice-status', (id) => ({ invoiceId: id, status: 'overdue' }))}>Mark overdue</button>
          </BulkBar>
          <Table empty={!invDesk.filtered.length} head={[can('collect-invoice') ? all(invDesk.visible) : '', 'Invoice', 'Customer', 'Amount', 'Due', 'Status', 'Actions']}>
            {invDesk.visible.map((r) => {
              const id = s(r.id);
              const href = `/admin/invoices/?q=${encodeURIComponent(s(r.invoice_number || id))}`;
              return (
                <tr key={id}>
                  <td>{can('collect-invoice') ? check(id) : null}</td>
                  <td><Link href={href} className="font-mono text-[11.5px] hover:underline">{s(r.invoice_number) || id.slice(0, 8)}</Link><p className="text-[11px] text-muted-foreground">{s(r.plan_name)}</p></td>
                  <td>{s(r.customer_email) || '—'}</td>
                  <td className="font-medium">{money(r.total ?? r.amount)}</td>
                  <td className="whitespace-nowrap"><Due at={r.due_date || r.created_at} /></td>
                  <td className="capitalize">{s(r.status)}</td>
                  <td><div className="flex flex-wrap gap-1">
                    {can('collect-invoice') ? <>
                      <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(id, 'collect-invoice', { invoiceId: id }, 'Collection attempted', 'Collect from the wallet, or issue a Razorpay payment link?')}>Collect</button>
                      <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(id, 'send-invoice-copy', { invoiceId: id }, 'Invoice emailed')}>Email</button>
                    </> : null}
                    {writer ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void followUp(`Collect invoice ${s(r.invoice_number) || id.slice(0, 8)}`, 'invoice', id, href)}>Follow up</button> : null}
                  </div></td>
                </tr>
              );
            })}
          </Table>
          <DeskPager desk={invDesk} />
        </div>
      ) : null}

      {tab === 'payments' ? (
        <div className="space-y-3">
          <DeskToolbar desk={payDesk} {...tb} placeholder="Search order, plan, or customer" statuses={statusesOf(data.failed)} />
          <Table empty={!payDesk.filtered.length} head={['Order', 'Customer', 'Value', 'Status', 'Created', 'Actions']}>
            {payDesk.visible.map((r) => {
              const id = s(r.id);
              const href = `/admin/orders/?q=${encodeURIComponent(id)}`;
              return (
                <tr key={id}>
                  <td><Link href={href} className="font-medium hover:underline">{s(r.plan_name)}</Link><p className="font-mono text-[11px] text-muted-foreground">{id.slice(0, 8)}</p></td>
                  <td>{s(r.customer_email) || '—'}</td>
                  <td>{money(r.total)}</td>
                  <td className="capitalize">{s(r.status).replace(/_/g, ' ')}</td>
                  <td className="text-muted-foreground">{relativeTime(r.created_at)}</td>
                  <td><div className="flex flex-wrap gap-1">
                    {can('retry-failed-payment') && r.status !== 'pending_verification' ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(id, 'retry-failed-payment', { orderId: id }, 'Payment link created', 'Create a Razorpay payment link for this order?')}>Payment link</button> : null}
                    {writer ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void followUp(`Recover order ${id.slice(0, 8)} · ${s(r.plan_name)}`, 'order', id, href)}>Follow up</button> : null}
                  </div></td>
                </tr>
              );
            })}
          </Table>
          <DeskPager desk={payDesk} />
        </div>
      ) : null}

      {tab === 'support' ? (
        <div className="space-y-3">
          <DeskToolbar desk={ticketDesk} {...tb} placeholder="Search tickets" statuses={statusesOf(data.tickets)}
            presets={[{ label: 'All' }, { label: 'Unassigned', filters: { facets: { state: 'none' } } }, { label: 'SLA breached', filters: { facets: { state: 'sla' } } }, { label: 'Mine', filters: { facets: { state: 'mine' } } }]} />
          <Table empty={!ticketDesk.filtered.length} head={['Ticket', 'Customer', 'Priority', 'SLA', 'Assignee', 'Actions']}>
            {ticketDesk.visible.map((r) => {
              const id = s(r.id);
              const clock = sla(r);
              return (
                <tr key={id}>
                  <td><Link href={`/admin/tickets/?q=${encodeURIComponent(id)}`} className="font-medium hover:underline">{s(r.subject) || 'Ticket'}</Link><p className="text-[11px] text-muted-foreground">Opened {relativeTime(r.created_at)}</p></td>
                  <td>{s(r.customer_email) || '—'}</td>
                  <td className="capitalize">{s(r.priority)}</td>
                  <td className={clock.firstResponseBreached ? 'text-red-500' : 'text-muted-foreground'}>{formatSlaBadge(clock)}</td>
                  <td>{s(r.assigned_to) || 'Unassigned'}</td>
                  <td>{can('update-ticket') ? <div className="flex gap-1">
                    {r.assigned_to !== me ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(id, 'update-ticket', { ticketId: id, assigned_to: me }, 'Ticket assigned to you')}>Take</button> : null}
                    <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(id, 'update-ticket', { ticketId: id, status: 'resolved' }, 'Ticket resolved', 'Resolve this ticket?')}>Resolve</button>
                  </div> : null}</td>
                </tr>
              );
            })}
          </Table>
          <DeskPager desk={ticketDesk} />
        </div>
      ) : null}

      {tab === 'domains' ? (
        <div className="space-y-3">
          <DeskToolbar desk={domainDesk} {...tb} placeholder="Search domain or customer" statuses={statusesOf(data.domains)}
            presets={[{ label: 'All' }, { label: 'Auto-renew off', filters: { facets: { auto: 'off' } } }]} />
          <Table empty={!domainDesk.filtered.length} head={['Domain', 'Customer', 'Expires', 'Auto-renew', 'Status', 'Actions']}>
            {domainDesk.visible.map((r) => (
              <tr key={s(r.id)}>
                <td className="font-medium">{s(r.domain)}</td>
                <td>{s(r.customer_email) || '—'}</td>
                <td className="whitespace-nowrap"><Due at={r.expires_at} /></td>
                <td>{r.auto_renew ? 'On' : <span className="text-amber-500">Off</span>}</td>
                <td className="capitalize">{s(r.status)}</td>
                <td><div className="flex gap-1">
                  <Link href={`/admin/domains/?q=${encodeURIComponent(s(r.domain))}`} className={`${btn} h-7`}>Manage</Link>
                  {can('notify-customers') && r.user_id ? <button type="button" className={`${btn} h-7`} disabled={Boolean(busy)} onClick={() => void act(s(r.id), 'notify-customers', { audience: 'user', userId: r.user_id, type: 'billing', severity: 'warn', title: `${s(r.domain)} expires soon`, message: `${s(r.domain)} expires on ${date(r.expires_at)}. Renew it from your portal to keep it active.`, href: '/portal/domains/' }, 'Reminder sent', 'Send an expiry reminder to the customer portal?')}>Remind</button> : null}
                </div></td>
              </tr>
            ))}
          </Table>
          <DeskPager desk={domainDesk} />
        </div>
      ) : null}

      {tab === 'incidents' ? (
        <div className="space-y-3">
          {can('save-ops-incident') ? <IncidentForm busy={busy === 'new-incident'} onSave={(p) => act('new-incident', 'save-ops-incident', p, 'Incident recorded', p.audience !== 'internal' ? 'This will notify customers in their portal. Continue?' : undefined)} /> : null}
          {data.incidents.length ? data.incidents.map((i) => (
            <article key={i.id} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${i.severity === 'critical' || i.severity === 'major' ? 'bg-red-500/10 text-red-500' : 'bg-amber-500/10 text-amber-600'}`}>{i.severity}</span>
                <h3 className="text-[13.5px] font-semibold">{i.title}</h3>
                <span className="text-[11.5px] capitalize text-muted-foreground">{i.kind} · {i.status}</span>
                {can('save-ops-incident') ? (
                  <select aria-label="Incident status" className={`${ctl} ml-auto h-7`} value={i.status} disabled={Boolean(busy)}
                    onChange={(e) => {
                      const next = e.target.value;
                      const notify = i.audience !== 'internal' && window.confirm('Also notify customers about this update?');
                      void act(i.id, 'save-ops-incident', { id: i.id, status: next, notify }, 'Incident updated');
                    }}>
                    {['scheduled', 'investigating', 'identified', 'monitoring', 'resolved'].map((x) => <option key={x}>{x}</option>)}
                  </select>
                ) : null}
              </div>
              <p className="whitespace-pre-wrap text-[12.5px] text-muted-foreground">{i.body}</p>
              <p className="text-[11px] text-muted-foreground">
                {i.starts_at ? `${new Date(i.starts_at).toLocaleString()}${i.ends_at ? ` – ${new Date(i.ends_at).toLocaleString()}` : ''} · ` : ''}
                {i.audience === 'internal' ? 'Internal only' : `${i.notified_count} customer notifications sent`} · opened by {i.created_by} {relativeTime(i.created_at)}
              </p>
            </article>
          )) : <div className="rounded-lg border border-dashed border-border p-10 text-center text-[13px] text-muted-foreground">No incidents in the last 30 days.</div>}
        </div>
      ) : null}

      {tab === 'controls' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="Daily jobs" hint="Run the scheduled jobs now. Each run is recorded in the audit log.">
            <ul className="divide-y divide-border/50">
              {[
                { a: 'run-renewal-reminders', t: 'Renewal reminders', d: 'Issue upcoming renewal invoices and remind customers.', p: {} },
                { a: 'create-renewal-payment-links', t: 'Renewal payment links', d: `Create Razorpay links for invoices due in the next ${Math.min(days, 30)} days.`, p: { maxDays: Math.min(days, 30), limit: 40 } },
                { a: 'expire-due-subscriptions', t: 'Expire ended subscriptions', d: 'Apply period-end expiry to subscriptions that are not renewing.', p: {} },
                { a: 'sync-services', t: 'Repair missing services', d: 'Create service records for paid orders that have none.', p: {} },
                { a: 'run-meter-collectors', t: 'Collect usage', d: 'Record storage and tunnel usage now.', p: {} },
                { a: 'drain-mail-outbox', t: 'Send queued mail', d: 'Process up to 50 queued emails.', p: {} },
              ].filter((j) => can(j.a)).map((j) => (
                <li key={j.a} className="flex items-center justify-between gap-3 py-2">
                  <div><p className="text-[13px] font-medium">{j.t}</p><p className="text-[11.5px] text-muted-foreground">{j.d}</p></div>
                  <button type="button" className={btn} disabled={Boolean(busy)} onClick={() => void act(j.a, j.a, j.p, `${j.t} finished`, `Run ${j.t.toLowerCase()} now?`)}>
                    {busy === j.a ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Run'}
                  </button>
                </li>
              ))}
            </ul>
            {!['run-renewal-reminders', 'create-renewal-payment-links', 'sync-services', 'drain-mail-outbox'].some(can) ? <p className="text-[12px] text-muted-foreground">Your role cannot run jobs.</p> : null}
          </Card>
          <div className="space-y-3">
            <Card title="New customer purchases" hint="Pause new sign-up purchases during an outage or capacity shortage.">
              <div className="flex items-center justify-between gap-3">
                <span className={`text-[13px] font-medium ${data.purchasesOpen ? 'text-emerald-600' : 'text-red-500'}`}>{data.purchasesOpen ? 'Open' : 'Paused'}</span>
                {can('set-purchases-open') ? (
                  <button type="button" className={btn} disabled={Boolean(busy)} onClick={() => {
                    if (data.purchasesOpen) {
                      const reason = window.prompt('Why are purchases being paused?');
                      if (reason) void act('purchases', 'set-purchases-open', { open: false, reason }, 'Purchases paused');
                    } else void act('purchases', 'set-purchases-open', { open: true }, 'Purchases reopened', 'Reopen new customer purchases?');
                  }}>{data.purchasesOpen ? 'Pause purchases' : 'Reopen purchases'}</button>
                ) : null}
              </div>
            </Card>
            {can('notify-customers') ? <NoticeForm groups={can('set-purchases-open')} busy={busy === 'notice'} onSend={(p) => act('notice', 'notify-customers', p, 'Notice sent', p.audience === 'user' ? undefined : 'Send this notice to every matching customer?')} /> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TaskForm({ staff, me, busy, onSave }: { staff: string[]; me: string; busy: boolean; onSave: (p: Record<string, unknown>) => Promise<boolean> }) {
  const [f, setF] = useState({ title: '', detail: '', priority: 'normal', assignee_email: me, due: '' });
  return (
    <form className="flex flex-wrap gap-2 rounded-lg border border-border p-3" onSubmit={async (e) => {
      e.preventDefault();
      const { due, ...rest } = f;
      if (await onSave({ ...rest, due_at: due ? new Date(due).toISOString() : null })) setF({ ...f, title: '', detail: '', due: '' });
    }}>
      <input required minLength={3} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="New task" aria-label="Task title" className={`${ctl} min-w-[200px] flex-1`} />
      <input value={f.detail} onChange={(e) => setF({ ...f, detail: e.target.value })} placeholder="Details (optional)" aria-label="Task details" className={`${ctl} min-w-[180px] flex-1`} />
      <select aria-label="Task priority" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} className={ctl}>
        {['low', 'normal', 'high', 'urgent'].map((p) => <option key={p}>{p}</option>)}
      </select>
      <select aria-label="Task assignee" value={f.assignee_email} onChange={(e) => setF({ ...f, assignee_email: e.target.value })} className={`${ctl} max-w-[200px]`}>
        <option value="">Unassigned</option>
        {[...new Set([me, ...staff].filter(Boolean))].map((e) => <option key={e}>{e}</option>)}
      </select>
      <input type="datetime-local" aria-label="Due" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} className={ctl} />
      <button type="submit" className={btnPrimary} disabled={busy}><Plus className="h-3.5 w-3.5" /> Add task</button>
    </form>
  );
}

function IncidentForm({ busy, onSave }: { busy: boolean; onSave: (p: Record<string, unknown>) => Promise<boolean> }) {
  const blank = { title: '', body: '', kind: 'incident', severity: 'minor', audience: 'internal', starts_at: '', ends_at: '' };
  const [f, setF] = useState(blank);
  return (
    <form className="grid gap-2 rounded-lg border border-border p-3 md:grid-cols-4" onSubmit={async (e) => {
      e.preventDefault();
      const iso = (v: string) => (v ? new Date(v).toISOString() : null);
      if (await onSave({ ...f, starts_at: iso(f.starts_at), ends_at: iso(f.ends_at) })) setF(blank);
    }}>
      <input required minLength={4} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Incident or maintenance title" aria-label="Title" className={`${ctl} md:col-span-2`} />
      <select aria-label="Type" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={ctl}>
        <option value="incident">Incident</option><option value="maintenance">Maintenance</option><option value="announcement">Announcement</option>
      </select>
      <select aria-label="Severity" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })} className={ctl}>
        {['info', 'minor', 'major', 'critical'].map((x) => <option key={x}>{x}</option>)}
      </select>
      <textarea required minLength={8} rows={2} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="What is happening and what customers should expect" aria-label="Description" className={`${ctl} h-auto py-1.5 md:col-span-4`} />
      <label className="text-[11px] text-muted-foreground">Starts<input type="datetime-local" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} className={`${ctl} block w-full`} /></label>
      <label className="text-[11px] text-muted-foreground">Ends<input type="datetime-local" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} className={`${ctl} block w-full`} /></label>
      <label className="text-[11px] text-muted-foreground">Audience
        <select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} className={`${ctl} block w-full`}>
          <option value="internal">Staff only</option><option value="active">Customers with active services</option><option value="all">All customers</option>
        </select>
      </label>
      <button type="submit" className={`${btnPrimary} self-end`} disabled={busy}>Record</button>
    </form>
  );
}

function NoticeForm({ groups, busy, onSend }: { groups: boolean; busy: boolean; onSend: (p: Record<string, unknown>) => Promise<boolean> }) {
  const blank = { audience: 'user', email: '', plan: '', title: '', message: '', severity: 'info', type: 'system', href: '' };
  const [f, setF] = useState(blank);
  return (
    <Card title="Customer notice" hint="Delivers an in-app notification to the customer portal.">
      <form className="grid gap-2 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await onSend(f)) setF(blank); }}>
        <select aria-label="Audience" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} className={ctl}>
          <option value="user">One customer</option>
          {groups ? <><option value="active">Customers with active services</option><option value="plan">Customers on a plan</option><option value="all">All customers</option></> : null}
        </select>
        {f.audience === 'user' ? <input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="Customer email" aria-label="Customer email" className={ctl} />
          : f.audience === 'plan' ? <input required value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} placeholder="Exact plan name" aria-label="Plan name" className={ctl} /> : <span />}
        <input required minLength={3} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Title" aria-label="Notice title" className={`${ctl} sm:col-span-2`} />
        <textarea required minLength={5} rows={2} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Message" aria-label="Notice message" className={`${ctl} h-auto py-1.5 sm:col-span-2`} />
        <select aria-label="Category" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={ctl}>
          {['system', 'billing', 'security', 'support'].map((x) => <option key={x}>{x}</option>)}
        </select>
        <select aria-label="Tone" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })} className={ctl}>
          <option value="info">Info</option><option value="success">Success</option><option value="warn">Warning</option><option value="error">Critical</option>
        </select>
        <input value={f.href} onChange={(e) => setF({ ...f, href: e.target.value })} placeholder="Link path, e.g. /portal/billing/" aria-label="Link path" className={ctl} />
        <button type="submit" className={btnPrimary} disabled={busy}>Send notice</button>
      </form>
    </Card>
  );
}
