'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Loader2, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { btn, btnPrimary, ctl, downloadCsv, opsCall } from './desk-kit';
import { BarChart, Kpi, Panel, RangePicker, type RangeValue } from './report-kit';
import { relativeTime, rowsToCsv } from '@/lib/admin/deskFilters';
import { GRAINS, REPORT_RANGES, changePct, type Grain } from '@/lib/admin/reportRange';
import type { loadDashboardAnalytics } from '@/lib/admin/dashboardAnalytics';

type Report = Awaited<ReturnType<typeof loadDashboardAnalytics>>;
type Totals = Report['current'];
type Metric = 'revenue' | 'orders' | 'paid' | 'signups' | 'services' | 'tickets';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const int = (n: number) => Math.round(n).toLocaleString('en-IN');
const nice = (v: unknown) => String(v ?? '').replace(/_/g, ' ');
const DIMS: Array<[string, string]> = [
  ['product', 'Product'], ['plan', 'Plan'], ['status', 'Order status'], ['method', 'Payment method'],
  ['cycle', 'Billing cycle'], ['kind', 'New or renewal'], ['location', 'Location'], ['country', 'Country'],
];
const METRICS: Array<[Metric, string]> = [['revenue', 'Revenue'], ['orders', 'Orders'], ['paid', 'Paid orders'], ['signups', 'Sign-ups'], ['services', 'New services'], ['tickets', 'Tickets']];

export function DashboardReport({ refreshKey = 0, statusColors = {} }: { refreshKey?: number; statusColors?: Record<string, string> }) {
  const [range, setRange] = useState<RangeValue>({ range: '30d', from: '', to: '' });
  const [grain, setGrain] = useState<Grain | ''>('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [customer, setCustomer] = useState('');
  const [metric, setMetric] = useState<Metric>('revenue');
  const [dim, setDim] = useState('product');
  const [showFilters, setShowFilters] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [feed, setFeed] = useState<'orders' | 'tickets' | 'staff'>('orders');
  const [ready, setReady] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    let saved: Record<string, string> = {};
    try { saved = JSON.parse(window.localStorage.getItem('admin-dashboard') || '{}'); } catch { /* ignore */ }
    const r = p.get('range') || saved.range;
    if (r && REPORT_RANGES.some((x) => x.key === r)) setRange({ range: r as RangeValue['range'], from: p.get('from') || saved.from || '', to: p.get('to') || saved.to || '' });
    const f: Record<string, string> = {};
    for (const [k] of DIMS) { const v = p.get(k); if (v) f[k] = v; }
    const c = p.get('customer');
    if (c) { f.customer = c; setCustomer(c); }
    setFilters(f);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    for (const k of ['range', 'from', 'to', 'customer', ...DIMS.map(([d]) => d)]) url.searchParams.delete(k);
    if (range.range !== '30d') url.searchParams.set('range', range.range);
    if (range.range === 'custom') { url.searchParams.set('from', range.from); url.searchParams.set('to', range.to); }
    for (const [k, v] of Object.entries(filters)) if (v) url.searchParams.set(k, v);
    window.history.replaceState(window.history.state, '', url.href);
    try { window.localStorage.setItem('admin-dashboard', JSON.stringify(range)); } catch { /* ignore */ }
  }, [ready, range, filters]);

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => {
      if ((f.customer || '') === customer.trim()) return f;
      const next = { ...f };
      if (customer.trim()) next.customer = customer.trim(); else delete next.customer;
      return next;
    }), 400);
    return () => clearTimeout(t);
  }, [customer]);

  const load = useCallback(async () => {
    const id = ++seq.current;
    setBusy(true);
    const r = await opsCall<{ data: Report }>('get-dashboard-analytics', { ...range, grain, ...filters });
    if (id !== seq.current) return;
    setBusy(false);
    if (r.ok && r.data.data) { setReport(r.data.data); setError(''); } else setError(r.error || 'Report could not be loaded.');
  }, [range, grain, filters]);
  useEffect(() => { if (ready) void load(); }, [ready, load, refreshKey]);

  const setFilter = (k: string, v: string) => {
    if (k === 'customer') setCustomer(v);
    setFilters((f) => { const next = { ...f }; if (v) next[k] = v; else delete next[k]; return next; });
  };
  const active = Object.entries(filters).filter(([, v]) => v);
  const c = report?.current;
  const prev = report?.previous;
  const delta = (k: keyof Totals) => (c && prev ? changePct(Number(c[k]) || 0, Number(prev[k]) || 0) : null);
  const metrics = METRICS.filter(([m]) => !report || ((m === 'revenue' || m === 'orders' || m === 'paid') ? report.finance : m === 'tickets' ? report.support : true));
  const shownMetric = metrics.some(([m]) => m === metric) ? metric : metrics[0]?.[0] || 'signups';
  const breakdown = report?.breakdowns[dim] || [];
  const top = Math.max(1, ...breakdown.map((b) => b.revenue || b.orders));
  const badge = (s: unknown) => <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusColors[String(s)] || 'bg-muted text-muted-foreground'}`}>{nice(s)}</span>;

  return (
    <section className="space-y-3" aria-label="Business report">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-sm font-semibold">Performance</h2>
        <RangePicker value={range} onChange={setRange} />
        <select aria-label="Group by" className={ctl} value={grain} onChange={(e) => setGrain(e.target.value as Grain | '')}>
          <option value="">Group: auto</option>
          {GRAINS.map((g) => <option key={g} value={g}>By {g}</option>)}
        </select>
        {report?.finance !== false ? (
          <button type="button" className={btn} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal className="h-3.5 w-3.5" />Filters{active.length ? ` (${active.length})` : ''}</button>
        ) : null}
        <div className="ml-auto flex gap-2">
          <button type="button" className={btn} onClick={() => void load()} aria-label="Refresh report"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /></button>
          <button type="button" className={btn} disabled={!report} onClick={() => report && downloadCsv('dashboard', rowsToCsv(report.series, [
            { label: 'Period', value: (r) => r.t }, ...metrics.map(([m, l]) => ({ label: l, value: (r: Report['series'][number]) => r[m] })),
          ]))}><Download className="h-3.5 w-3.5" />Export</button>
        </div>
      </div>

      {showFilters ? (
        <div className="grid gap-3 rounded-lg border border-border bg-muted/10 p-3 sm:grid-cols-3 lg:grid-cols-5">
          <label className="space-y-1 text-[11px] font-medium text-muted-foreground"><span>Customer email</span>
            <input className={`${ctl} block w-full`} value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Any customer" />
          </label>
          {DIMS.map(([k, l]) => (
            <label key={k} className="space-y-1 text-[11px] font-medium text-muted-foreground"><span>{l}</span>
              <select className={`${ctl} block w-full`} value={filters[k] || ''} onChange={(e) => setFilter(k, e.target.value)}>
                <option value="">Any</option>
                {(report?.options[k] || []).map((o) => <option key={o} value={o}>{nice(o)}</option>)}
              </select>
            </label>
          ))}
        </div>
      ) : null}
      {active.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
          {active.map(([k, v]) => (
            <button key={k} type="button" onClick={() => setFilter(k, '')} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 hover:bg-muted/70" aria-label={`Remove ${k} filter`}>
              {DIMS.find(([d]) => d === k)?.[1] || 'Customer'}: {nice(v)} <X className="h-3 w-3" />
            </button>
          ))}
          <button type="button" className="text-muted-foreground underline" onClick={() => { setFilters({}); setCustomer(''); }}>Clear all</button>
          <span className="text-muted-foreground">Filters apply to orders and revenue.</span>
        </div>
      ) : null}

      {error ? <div role="alert" className="flex justify-between rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400"><span>{error}</span><button type="button" className="underline" onClick={() => void load()}>Retry</button></div> : null}
      {!report && !error ? <div className="flex h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div> : null}

      {report && c ? (
        <div className={`space-y-3 transition-opacity ${busy ? 'opacity-60' : ''}`}>
          <p className="text-[11.5px] text-muted-foreground">
            {new Date(report.range.from).toLocaleDateString('en-IN', { dateStyle: 'medium' })} – {new Date(Date.parse(report.range.to) - 1).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
            {report.range.compared ? ' · changes compare with the previous period of the same length' : ''}
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {report.finance ? <>
              <Kpi label="Paid revenue" value={inr(c.revenue)} change={delta('revenue')} hint={`${int(c.paidOrders)} paid`} />
              <Kpi label="Orders" value={int(c.orders)} change={delta('orders')} hint={`${c.conversion.toFixed(0)}% paid`} />
              <Kpi label="Average order" value={inr(c.aov)} change={delta('aov')} hint={`${int(c.buyers)} buyers`} />
              <Kpi label="Renewals" value={int(c.renewals)} change={delta('renewals')} hint={`Refunds ${inr(c.refunds)}`} />
            </> : null}
            <Kpi label="New sign-ups" value={int(c.signups)} change={delta('signups')} hint={`${int(c.leads)} leads`} />
            <Kpi label="New services" value={int(c.services)} change={delta('services')} />
            {report.finance ? <>
              <Kpi label="Awaiting payment" value={inr(c.unpaid)} change={delta('unpaid')} invert />
              <Kpi label="Discounts" value={inr(c.discounts)} change={delta('discounts')} invert />
              <Kpi label="Tax collected" value={inr(c.tax)} change={delta('tax')} />
            </> : null}
            {report.support ? <>
              <Kpi label="Tickets opened" value={int(c.tickets)} change={delta('tickets')} invert hint={`${int(c.resolved)} resolved`} />
              <Kpi label="First response" value={c.responseMin == null ? '—' : c.responseMin < 90 ? `${Math.round(c.responseMin)}m` : `${(c.responseMin / 60).toFixed(1)}h`} />
              <Kpi label="Satisfaction" value={c.csat == null ? '—' : `${c.csat.toFixed(1)} / 5`} />
            </> : null}
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <Panel title="Trend" className="lg:col-span-2" action={
              <div className="flex flex-wrap gap-1">{metrics.map(([m, l]) => (
                <button key={m} type="button" aria-pressed={shownMetric === m} onClick={() => setMetric(m)} className={`rounded-full border px-2 py-0.5 text-[11px] ${shownMetric === m ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>{l}</button>
              ))}</div>}>
              <BarChart points={report.series.map((p) => ({ t: p.t, value: p[shownMetric] }))} grain={report.range.grain} format={shownMetric === 'revenue' ? inr : int} />
            </Panel>
            {report.finance ? (
              <Panel title="Breakdown" action={<select aria-label="Breakdown by" className={ctl} value={dim} onChange={(e) => setDim(e.target.value)}>{DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}>
                <div className="space-y-2">
                  {breakdown.map((b) => (
                    <button key={b.key} type="button" className="block w-full text-left" title="Filter by this" onClick={() => setFilter(dim, filters[dim] === b.key ? '' : b.key)}>
                      <span className="flex justify-between gap-2 text-[12px]"><span className="truncate capitalize">{nice(b.key)}</span><span className="tabular-nums">{inr(b.revenue)}</span></span>
                      <span className="mt-0.5 block h-1.5 rounded bg-muted"><span className="block h-1.5 rounded bg-primary/70" style={{ width: `${((b.revenue || b.orders) / top) * 100}%` }} /></span>
                      <span className="text-[10.5px] text-muted-foreground">{b.paid} of {b.orders} paid</span>
                    </button>
                  ))}
                  {!breakdown.length ? <p className="text-[12px] text-muted-foreground">No orders in this period.</p> : null}
                </div>
              </Panel>
            ) : (
              <Panel title="Services by status">
                {report.services.map((s) => <p key={s.key} className="flex justify-between py-1 text-[12.5px]"><span className="capitalize">{nice(s.key)}</span><span className="tabular-nums">{s.count}</span></p>)}
              </Panel>
            )}
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <Panel title="In this period" className="lg:col-span-2" action={
              <div className="flex gap-1">
                {([['orders', 'Orders', report.finance], ['tickets', 'Tickets', report.support], ['staff', 'Staff actions', true]] as const).filter((x) => x[2]).map(([id, l]) => (
                  <button key={id} type="button" className={`${feed === id ? btnPrimary : btn} h-7`} onClick={() => setFeed(id)}>{l}</button>
                ))}
                <Link href={feed === 'orders' ? '/admin/orders/' : feed === 'tickets' ? '/admin/tickets/' : '/admin/logs/'} className="ml-1 self-center text-[11.5px] text-primary hover:underline">View all</Link>
              </div>}>
              <div className="max-h-[340px] overflow-auto">
                <table className="w-full text-[12px]">
                  <tbody className="divide-y divide-border/50">
                    {feed === 'orders' ? report.recentOrders.map((o) => (
                      <tr key={String(o.id)}>
                        <td className="py-2 pr-2"><Link href={`/admin/orders/?q=${o.id}`} className="font-medium hover:underline">{String(o.plan_name || 'Order')}</Link><span className="block text-[11px] text-muted-foreground">{String(o.user_email || '')}{o.domain ? ` · ${o.domain}` : ''}</span></td>
                        <td className="py-2 pr-2 tabular-nums">{inr(Number(o.total) || 0)}</td><td className="py-2 pr-2">{badge(o.status)}</td><td className="py-2 text-right text-muted-foreground whitespace-nowrap">{relativeTime(o.created_at)}</td>
                      </tr>
                    )) : feed === 'tickets' ? report.recentTickets.map((t) => (
                      <tr key={String(t.id)}>
                        <td className="py-2 pr-2"><Link href={`/admin/tickets/?q=${t.id}`} className="font-medium hover:underline">{String(t.subject || 'Ticket')}</Link><span className="block text-[11px] text-muted-foreground">{String(t.user_email || '')}</span></td>
                        <td className="py-2 pr-2 capitalize">{String(t.priority || '')}</td><td className="py-2 pr-2">{badge(t.status)}</td><td className="py-2 text-right text-muted-foreground whitespace-nowrap">{relativeTime(t.created_at)}</td>
                      </tr>
                    )) : report.activity.map((a) => (
                      <tr key={String(a.id)}>
                        <td className="py-2 pr-2"><span className="font-medium">{String(a.description || a.type)}</span><span className="block text-[11px] text-muted-foreground">{String(a.admin_email || '')} · {nice(a.type)}</span></td>
                        <td className="py-2 text-right text-muted-foreground whitespace-nowrap">{relativeTime(a.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!(feed === 'orders' ? report.recentOrders : feed === 'tickets' ? report.recentTickets : report.activity).length ? <p className="py-6 text-center text-[12px] text-muted-foreground">Nothing in this period.</p> : null}
              </div>
            </Panel>
            {report.finance ? (
              <Panel title="Top customers">
                <div className="space-y-1.5">
                  {report.customers.map((u) => (
                    <div key={u.userId || u.email} className="flex items-center justify-between gap-2 text-[12px]">
                      <button type="button" className="min-w-0 truncate text-left hover:underline" title="Filter by this customer" onClick={() => setFilter('customer', u.email)}>{u.email || u.userId.slice(0, 8)}</button>
                      <span className="shrink-0 tabular-nums">{inr(u.revenue)} <span className="text-muted-foreground">· {u.orders}</span></span>
                    </div>
                  ))}
                  {!report.customers.length ? <p className="text-[12px] text-muted-foreground">No paid orders in this period.</p> : null}
                </div>
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-1.5 text-[11.5px] font-medium text-muted-foreground">Services by status</p>
                  <div className="flex flex-wrap gap-1.5">{report.services.map((s) => <Link key={s.key} href={`/admin/services/?status=${encodeURIComponent(s.key)}`} className="rounded bg-muted px-2 py-0.5 text-[11px] capitalize hover:bg-muted/70">{nice(s.key)} {s.count}</Link>)}</div>
                </div>
              </Panel>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
