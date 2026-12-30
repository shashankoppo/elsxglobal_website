'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { AutoToolbar, DeskPager, DeskToolbar, btn, btnPrimary, ctl, downloadCsv, opsCall, useAutoDesk, useDesk } from './desk-kit';
import { BarChart, Kpi, Panel, RangePicker, ServerPager, type RangeValue } from './report-kit';
import { rowsToCsv, toTime } from '@/lib/admin/deskFilters';
import { autoGrain, resolveRange } from '@/lib/admin/reportRange';
import { operationLabel } from '@/lib/domains/analytics';
import { bpsLabel, sumSales, type DomainSale, type ExtensionEconomics, type PriceLine } from '@/lib/domains/economics';
import type { DomainQuote } from '@/lib/domains/pricing';
import { formatPaise } from '@/lib/i18n/format';

export const money = (p: number) => formatPaise(p);
export const when = (v?: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const day = (v?: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—');
const KIND: Record<string, string> = { register: 'Registration', renew: 'Renewal', transfer: 'Transfer' };

export type StaffOp = {
  id: string; service_id: string | null; domain: string; operation: string; status: string; response_code?: string | null;
  response_detail?: string | null; actor?: string | null; created_at?: string | null; completed_at?: string | null; email?: string;
  summary?: Record<string, unknown>;
};
export type ExtensionRow = ExtensionEconomics & { held: number; bookRenewalPaise: number; bookCostPaise: number; sales: ReturnType<typeof sumSales> };

export function Margin({ bps }: { bps: number | null | undefined }) {
  if (bps == null) return <span className="text-muted-foreground">—</span>;
  return <span className={`tabular-nums ${bps < 0 ? 'text-red-500' : bps < 1500 ? 'text-amber-500' : 'text-emerald-500'}`}>{bpsLabel(bps)}</span>;
}

export function PriceCell({ line }: { line: PriceLine }) {
  return (
    <div className="min-w-[118px] text-[12px] leading-5">
      <p className="font-semibold tabular-nums">{money(line.sell)}{line.floored ? <span className="ml-1 text-[10px] font-normal text-amber-500" title={`Configured ${money(line.configured)} was raised to the minimum margin`}>floor</span> : null}</p>
      <p className="text-muted-foreground tabular-nums">{line.cost ? <>cost {money(line.cost)}</> : 'cost unknown'}</p>
      {line.cost ? <p className="tabular-nums">{money(line.profit)} · <Margin bps={line.marginBps} /></p> : null}
    </div>
  );
}

function inRange(v: string | null, r: RangeValue) {
  const res = resolveRange(r);
  const t = toTime(v);
  return (res.from == null || t >= res.from) && t < res.to;
}

function bucketSeries(sales: DomainSale[], r: RangeValue, metric: 'net' | 'profit' | 'orders') {
  const res = resolveRange(r);
  const times = sales.map((s) => toTime(s.createdAt)).filter(Number.isFinite);
  const start = res.from ?? (times.length ? Math.min(...times) : res.to - 30 * 86_400_000);
  const grain = autoGrain(start, res.to);
  const IST = 330 * 60_000;
  const floor = (t: number) => {
    const d = new Date(t + IST);
    if (grain === 'hour') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours());
    if (grain === 'month') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return grain === 'week' ? base - ((d.getUTCDay() + 6) % 7) * 86_400_000 : base;
  };
  const next = (t: number) => {
    if (grain === 'month') { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); }
    return t + (grain === 'hour' ? 3_600_000 : grain === 'week' ? 7 * 86_400_000 : 86_400_000);
  };
  const buckets = new Map<number, number>();
  for (let t = floor(start), i = 0; t <= floor(res.to - 1) && i < 500; t = next(t), i++) buckets.set(t, 0);
  for (const s of sales) {
    if (!s.paid) continue;
    const k = floor(toTime(s.createdAt));
    if (buckets.has(k)) buckets.set(k, buckets.get(k)! + (metric === 'net' ? s.netPaise : metric === 'profit' ? s.profitPaise : 1));
  }
  return { grain, points: [...buckets].map(([t, value]) => ({ t: new Date(t).toISOString().slice(0, 16), value: Math.max(0, value) })) };
}

export function DomainSales({ sales, extensions, onOpen }: { sales: DomainSale[]; extensions: ExtensionRow[]; onOpen: (id: string) => void }) {
  const [range, setRange] = useState<RangeValue>({ range: '90d', from: '', to: '' });
  const [metric, setMetric] = useState<'net' | 'profit' | 'orders'>('net');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('paid');
  const [view, setView] = useState<'orders' | 'extensions'>('orders');
  const scoped = sales.filter((s) => inRange(s.createdAt, range));
  const needle = q.trim().toLowerCase();
  const rows = scoped.filter((s) => (status === 'all' || (status === 'paid' ? s.paid : !s.paid)) && (!needle || `${s.domain} ${s.email} ${s.orderId}`.toLowerCase().includes(needle)));
  const desk = useDesk(rows, {
    desk: 'domain-sales', local: true, source: scoped,
    amount: (s) => s.netPaise / 100, amountLabel: 'Net revenue',
    facets: [
      { key: 'kind', label: 'Type', value: (s) => s.kind, options: Object.entries(KIND).map(([value, label]) => ({ value, label })) },
      { key: 'tld', label: 'Extension', value: (s) => s.tld },
      { key: 'years', label: 'Term (years)', value: (s) => s.years },
      { key: 'margin', label: 'Margin', value: () => '', options: [{ value: 'loss', label: 'Loss' }, { value: 'low', label: 'Under 15%' }, { value: 'unknown', label: 'Cost unknown' }, { value: 'discount', label: 'Discounted' }],
        match: (s, v) => (v === 'loss' ? s.costPaise > 0 && s.profitPaise < 0 : v === 'low' ? s.marginBps != null && s.marginBps < 1500 : v === 'unknown' ? !s.costPaise : s.discountPaise > 0) },
    ],
    sorts: [
      { key: 'date', label: 'Date', value: (s) => toTime(s.createdAt) },
      { key: 'net', label: 'Net revenue', value: (s) => s.netPaise },
      { key: 'profit', label: 'Profit', value: (s) => s.profitPaise },
      { key: 'margin', label: 'Margin', value: (s) => s.marginBps },
    ],
    columns: [
      { label: 'Date', value: (s) => s.createdAt }, { label: 'Order', value: (s) => s.orderId }, { label: 'Domain', value: (s) => s.domain },
      { label: 'Customer', value: (s) => s.email }, { label: 'Type', value: (s) => s.kind }, { label: 'Years', value: (s) => s.years },
      { label: 'Status', value: (s) => s.status }, { label: 'List INR', value: (s) => s.listPaise / 100 }, { label: 'Discount INR', value: (s) => s.discountPaise / 100 },
      { label: 'Net INR', value: (s) => s.netPaise / 100 }, { label: 'Tax INR', value: (s) => s.taxPaise / 100 }, { label: 'Cost INR', value: (s) => s.costPaise / 100 },
      { label: 'Profit INR', value: (s) => s.profitPaise / 100 }, { label: 'Margin %', value: (s) => (s.marginBps == null ? '' : s.marginBps / 100) },
    ],
  });
  const sum = sumSales(scoped);
  const series = bucketSeries(scoped, range, metric);
  const byKind = (['register', 'renew', 'transfer'] as const).map((k) => ({ k, ...sumSales(scoped.filter((s) => s.kind === k)) }));
  const ext = extensions.map((e) => ({ ...e, period: sumSales(scoped.filter((s) => s.planId === e.planId)) })).filter((e) => e.held || e.period.orders || e.row.enabled);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RangePicker value={range} onChange={setRange} />
        <p className="text-[11.5px] text-muted-foreground">Net revenue excludes tax. Cost uses the current registrar rate for each extension.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Net revenue" value={money(sum.netPaise)} hint={`${sum.orders} paid orders`} />
        <Kpi label="Registrar cost" value={sum.costedOrders ? money(sum.costPaise) : '—'} hint={`${sum.costedOrders} of ${sum.orders} costed`} />
        <Kpi label="Gross profit" value={sum.costedOrders ? money(sum.profitPaise) : '—'} hint={<><Margin bps={sum.marginBps} /> margin</>} />
        <Kpi label="Discounts given" value={money(sum.discountPaise)} hint={`Tax collected ${money(sum.taxPaise)}`} />
        <Kpi label="Unpaid or failed" value={sum.unpaid} hint="orders in this period" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <Panel title="Sales over time" action={
          <select aria-label="Chart metric" className={ctl} value={metric} onChange={(e) => setMetric(e.target.value as typeof metric)}>
            <option value="net">Net revenue</option><option value="profit">Gross profit</option><option value="orders">Orders</option>
          </select>}>
          <BarChart points={series.points} grain={series.grain} format={metric === 'orders' ? undefined : money} height={150} />
        </Panel>
        <Panel title="By order type">
          <div className="space-y-3">
            {byKind.map((b) => (
              <div key={b.k} className="text-[12.5px]">
                <p className="flex justify-between"><span className="font-medium">{KIND[b.k]}</span><span className="tabular-nums">{money(b.netPaise)}</span></p>
                <p className="flex justify-between text-[11.5px] text-muted-foreground"><span>{b.orders} orders</span><span>{b.costedOrders ? <>{money(b.profitPaise)} · <Margin bps={b.marginBps} /></> : '—'}</span></p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="flex gap-1.5" role="tablist">
        {([['orders', 'Orders'], ['extensions', 'By extension']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? btnPrimary : btn} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      {view === 'orders' ? (
        <div className="space-y-3">
          <DeskToolbar desk={desk} query={q} onQuery={setQ} placeholder="Search domain, customer, or order" status={status} onStatus={setStatus}
            statuses={[{ value: 'paid', label: 'Paid' }, { value: 'unpaid', label: 'Unpaid or failed' }]} statusLabel="All orders" />
          <SalesTable rows={desk.visible} onOpen={onOpen} footer={<DeskPager desk={desk} />} />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-[12.5px]">
            <thead className="bg-muted/40 text-[11.5px] text-muted-foreground"><tr>{['Extension', 'Registration', 'Renewal', 'Transfer', 'Held', 'Renewal book', 'Period revenue', 'Period profit'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border/60">
              {ext.sort((a, b) => b.period.netPaise - a.period.netPaise || b.held - a.held).map((e) => (
                <tr key={e.planId} className="align-top">
                  <td className="px-3 py-2 font-semibold">{e.tld}<span className="block text-[10.5px] font-normal text-muted-foreground">{e.row.enabled ? e.rate.category : 'Hidden'}</span></td>
                  <td className="px-3 py-2"><PriceCell line={e.register} /></td>
                  <td className="px-3 py-2"><PriceCell line={e.renew} /></td>
                  <td className="px-3 py-2"><PriceCell line={e.transfer} /></td>
                  <td className="px-3 py-2 tabular-nums">{e.held}</td>
                  <td className="px-3 py-2 tabular-nums">{money(e.bookRenewalPaise)}{e.bookCostPaise ? <span className="block text-[11px] text-muted-foreground">cost {money(e.bookCostPaise)}</span> : null}</td>
                  <td className="px-3 py-2 tabular-nums">{money(e.period.netPaise)}<span className="block text-[11px] text-muted-foreground">{e.period.orders} orders</span></td>
                  <td className="px-3 py-2 tabular-nums">{e.period.costedOrders ? <>{money(e.period.profitPaise)}<span className="block text-[11px]"><Margin bps={e.period.marginBps} /></span></> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SalesTable({ rows, onOpen, footer }: { rows: DomainSale[]; onOpen?: (id: string) => void; footer?: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-[12.5px]">
        <thead className="bg-muted/40 text-[11.5px] text-muted-foreground"><tr>{['Date', 'Domain', 'Type', 'List price', 'Discount', 'Net', 'Cost', 'Profit', 'Status'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((s) => (
            <tr key={s.orderId}>
              <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{day(s.createdAt)}</td>
              <td className="px-3 py-2">
                {onOpen && s.serviceId ? <button type="button" className="font-medium hover:underline" onClick={() => onOpen(s.serviceId!)}>{s.domain}</button> : <span className="font-medium">{s.domain || s.tld}</span>}
                <span className="block text-[11px] text-muted-foreground">{s.email}</span>
              </td>
              <td className="px-3 py-2 whitespace-nowrap">{KIND[s.kind]} · {s.years}y</td>
              <td className="px-3 py-2 tabular-nums">{money(s.listPaise)}</td>
              <td className="px-3 py-2 tabular-nums text-muted-foreground">{s.discountPaise ? `−${money(s.discountPaise)}` : '—'}</td>
              <td className="px-3 py-2 font-medium tabular-nums">{money(s.netPaise)}</td>
              <td className="px-3 py-2 tabular-nums text-muted-foreground">{s.costPaise ? money(s.costPaise) : '—'}</td>
              <td className="px-3 py-2 tabular-nums whitespace-nowrap">{s.costPaise ? <>{money(s.profitPaise)} <span className="text-[11px]"><Margin bps={s.marginBps} /></span></> : '—'}</td>
              <td className="px-3 py-2"><Link href={`/admin/orders/?q=${s.orderId}`} className={`hover:underline ${s.paid ? 'text-emerald-500' : 'text-muted-foreground'}`}>{s.status.replace(/_/g, ' ')}</Link></td>
            </tr>
          ))}
          {!rows.length ? <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">No domain orders in this view.</td></tr> : null}
        </tbody>
      </table>
      {footer}
    </div>
  );
}

type QuoteRow = { domain: string; tld: string; planId: string; availability: string; enabled: boolean; quote: DomainQuote | null; costPaise: number; profitPaise: number; economics: ExtensionEconomics };

export function DomainQuoteTool() {
  const [form, setForm] = useState({ domain: '', email: '', kind: 'register', years: 1 });
  const [rows, setRows] = useState<QuoteRow[] | null>(null);
  const [customer, setCustomer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true); setError('');
    const r = await opsCall<{ results: QuoteRow[]; customer: string }>('domain-console', { op: 'quote', ...form });
    setBusy(false);
    if (!r.ok) { setError(r.error); setRows(null); return; }
    setRows(r.data.results); setCustomer(r.data.customer);
  };
  return (
    <div className="space-y-4">
      <Panel title="Check availability and quote a price">
        <form className="grid gap-2 md:grid-cols-[1.4fr_1.4fr_auto_auto_auto]" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input required aria-label="Domain" className={ctl} placeholder="example.com or a keyword" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} />
          <input type="email" aria-label="Customer email" className={ctl} placeholder="Customer email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <select aria-label="Order type" className={ctl} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select aria-label="Years" className={ctl} value={form.years} onChange={(e) => setForm({ ...form, years: Number(e.target.value) })}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((y) => <option key={y} value={y}>{y} year{y > 1 ? 's' : ''}</option>)}
          </select>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}Quote</button>
        </form>
        {error ? <p className="mt-2 text-[12.5px] text-red-500">{error}</p> : null}
        <p className="mt-2 text-[11.5px] text-muted-foreground">Prices exclude tax. Adding a customer applies their account pricing and portfolio discount.</p>
      </Panel>
      {rows ? (
        <div className="overflow-x-auto rounded-xl border border-border">
          <p className="border-b border-border px-3 py-2 text-[12px] text-muted-foreground">{customer ? `Pricing for ${customer}` : 'Standard public pricing'}</p>
          <table className="w-full text-[12.5px]">
            <thead className="bg-muted/40 text-[11.5px] text-muted-foreground"><tr>{['Domain', 'Availability', 'List price', 'Discount', 'Selling price', 'Cost', 'Profit', 'Next renewal'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border/60">
              {rows.map((r) => (
                <tr key={r.domain}>
                  <td className="px-3 py-2 font-medium">{r.domain}{!r.enabled ? <span className="ml-1 text-[10.5px] text-amber-500">hidden</span> : null}</td>
                  <td className={`px-3 py-2 capitalize ${r.availability === 'available' || r.availability === 'unregistered' ? 'text-emerald-500' : 'text-muted-foreground'}`}>{r.availability}</td>
                  {r.quote ? <>
                    <td className="px-3 py-2 tabular-nums">{money(r.quote.listPaise)}<span className="block text-[11px] text-muted-foreground">{r.quote.years}y</span></td>
                    <td className="px-3 py-2 tabular-nums" title={r.quote.discountReasons.join(', ')}>{r.quote.discountPaise ? `−${money(r.quote.discountPaise)}` : '—'}</td>
                    <td className="px-3 py-2 font-semibold tabular-nums">{money(r.quote.totalPaise)}</td>
                    <td className="px-3 py-2 tabular-nums text-muted-foreground">{r.costPaise ? money(r.costPaise) : '—'}</td>
                    <td className="px-3 py-2 tabular-nums">{r.costPaise ? <>{money(r.profitPaise)} <Margin bps={Math.round((r.profitPaise / r.quote.totalPaise) * 10000)} /></> : '—'}</td>
                    <td className="px-3 py-2 tabular-nums">{money(r.quote.nextRenewalPaise)}/yr</td>
                  </> : <td colSpan={6} className="px-3 py-2 text-muted-foreground">No quote available.</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

type Facets = Record<'operation' | 'status' | 'actor', Array<{ value: string; count: number }>>;

export function DomainLog({ onOpen, serviceId }: { onOpen?: (id: string) => void; serviceId?: string }) {
  const [range, setRange] = useState<RangeValue>({ range: '30d', from: '', to: '' });
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [f, setF] = useState({ operation: '', status: '', actor: '' });
  const [offset, setOffset] = useState(0);
  const [size, setSize] = useState(50);
  const [data, setData] = useState<{ operations: StaffOp[]; total: number; failed: number; facets: Facets } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => { setQuery(q); setOffset(0); }, 300); return () => clearTimeout(t); }, [q]);
  const payload = useCallback(() => {
    const r = resolveRange(range);
    return { op: 'search-ops', q: query, ...f, serviceId, from: r.from == null ? '' : new Date(r.from).toISOString(), to: new Date(r.to).toISOString() };
  }, [range, query, f, serviceId]);
  const load = useCallback(async () => {
    setBusy(true);
    const r = await opsCall<NonNullable<typeof data>>('domain-console', { ...payload(), limit: size, offset });
    setBusy(false);
    if (r.ok) { setData(r.data); setError(''); } else setError(r.error);
  }, [payload, size, offset]);
  useEffect(() => { void load(); }, [load]);

  const exportAll = async () => {
    const r = await opsCall<{ operations: StaffOp[] }>('domain-console', { ...payload(), limit: 1000, offset: 0 });
    if (!r.ok) { setError(r.error); return; }
    downloadCsv('domain-operations', rowsToCsv(r.data.operations, [
      { label: 'Time', value: (o) => o.created_at }, { label: 'Domain', value: (o) => o.domain }, { label: 'Customer', value: (o) => o.email },
      { label: 'Operation', value: (o) => operationLabel(o.operation) }, { label: 'Status', value: (o) => o.status }, { label: 'Actor', value: (o) => o.actor },
      { label: 'Code', value: (o) => o.response_code }, { label: 'Detail', value: (o) => o.response_detail },
    ]));
  };
  const pick = (k: keyof Facets, label: string, fmt: (v: string) => string = (v) => v.replace(/_/g, ' ')) => (
    <select aria-label={label} className={ctl} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setOffset(0); }}>
      <option value="">{label}: all</option>
      {(data?.facets[k] || []).map((o) => <option key={o.value} value={o.value}>{fmt(o.value)} ({o.count})</option>)}
    </select>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search domain log" className={`${ctl} min-w-[220px] flex-1`} placeholder="Search domain, customer, detail, or code" value={q} onChange={(e) => setQ(e.target.value)} />
        <RangePicker value={range} onChange={(v) => { setRange(v); setOffset(0); }} />
        {pick('operation', 'Action', operationLabel)}
        {pick('status', 'Result')}
        {pick('actor', 'Actor')}
        <button type="button" className={btn} onClick={() => void load()} aria-label="Refresh log"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /></button>
        <button type="button" className={btn} onClick={() => void exportAll()} disabled={!data?.total}><Download className="h-3.5 w-3.5" />Export</button>
      </div>
      {error ? <p className="text-[12.5px] text-red-500">{error}</p> : null}
      {data ? <p className="text-[11.5px] text-muted-foreground">{data.total.toLocaleString('en-IN')} events · <span className={data.failed ? 'text-red-500' : ''}>{data.failed} failed</span></p> : null}
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-[12.5px]">
          <thead className="bg-muted/40 text-[11.5px] text-muted-foreground"><tr>{['Time', 'Domain', 'Action', 'Result', 'Actor', 'Detail'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border/60">
            {(data?.operations || []).map((o) => (
              <tr key={o.id} className="cursor-pointer align-top hover:bg-muted/30" onClick={() => setOpen(open === o.id ? null : o.id)}>
                <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{when(o.created_at)}</td>
                <td className="px-3 py-2">
                  {onOpen && o.service_id ? <button type="button" className="font-medium hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(o.service_id!); }}>{o.domain}</button> : <span className="font-medium">{o.domain}</span>}
                  <span className="block text-[11px] text-muted-foreground">{o.email}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{operationLabel(o.operation)}</td>
                <td className={`px-3 py-2 ${o.status === 'failed' || o.status === 'rejected' ? 'text-red-500' : o.status === 'completed' ? 'text-emerald-500' : 'text-amber-500'}`}>{o.status.replace(/_/g, ' ')}</td>
                <td className="px-3 py-2">{o.actor || 'system'}</td>
                <td className="max-w-[420px] px-3 py-2 text-muted-foreground">
                  <span className={open === o.id ? 'break-words' : 'line-clamp-1'}>{o.response_code ? `[${o.response_code}] ` : ''}{o.response_detail || '—'}</span>
                  {open === o.id ? (
                    <div className="mt-1 space-y-0.5 text-[11px]">
                      <p>Completed {when(o.completed_at)}</p>
                      {o.summary && Object.keys(o.summary).length ? <pre className="overflow-x-auto rounded bg-muted/40 p-2">{JSON.stringify(o.summary, null, 2)}</pre> : null}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
            {data && !data.operations.length ? <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No domain events match.</td></tr> : null}
            {!data && !error ? <tr><td colSpan={6} className="p-6"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr> : null}
          </tbody>
        </table>
        {data ? <ServerPager total={data.total} offset={offset} size={size} onOffset={setOffset} onSize={(n) => { setSize(n); setOffset(0); }} /> : null}
      </div>
    </div>
  );
}

type ApiCall = { id: string; endpoint: string; method: string; status: number; ip: string; ms: number; at: string; email: string; key: string };

export function DomainApiCalls({ keys }: { keys: Array<{ id: string; name: string; email: string }> }) {
  const [days, setDays] = useState(30);
  const [keyId, setKeyId] = useState('');
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [calls, setCalls] = useState<ApiCall[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    void opsCall<{ calls: ApiCall[] }>('domain-console', { op: 'api-calls', days, keyId, errorsOnly }).then((r) => {
      if (r.ok) { setCalls(r.data.calls); setError(''); } else setError(r.error);
    });
  }, [days, keyId, errorsOnly]);
  const desk = useAutoDesk(calls, 'domain-api-calls', { local: true, search: true, skip: ['status'] });
  return (
    <Panel title="API request log" action={
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Period" className={ctl} value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} day{d > 1 ? 's' : ''}</option>)}</select>
        <select aria-label="API key" className={ctl} value={keyId} onChange={(e) => setKeyId(e.target.value)}><option value="">All keys</option>{keys.map((k) => <option key={k.id} value={k.id}>{k.name} · {k.email}</option>)}</select>
        <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" checked={errorsOnly} onChange={(e) => setErrorsOnly(e.target.checked)} />Errors only</label>
      </div>}>
      {error ? <p className="mb-2 text-[12.5px] text-red-500">{error}</p> : null}
      <AutoToolbar desk={desk} placeholder="Search endpoint, customer, or IP" />
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead className="text-[11px] text-muted-foreground"><tr>{['Time', 'Request', 'Status', 'Latency', 'Customer', 'IP'].map((h) => <th key={h} className="px-2 py-1.5 text-left font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border/60">
            {desk.visible.map((c) => (
              <tr key={c.id}>
                <td className="px-2 py-1.5 whitespace-nowrap text-muted-foreground">{when(c.at)}</td>
                <td className="px-2 py-1.5 font-mono text-[11px]">{c.method} {c.endpoint}</td>
                <td className={`px-2 py-1.5 ${c.status >= 400 ? 'text-red-500' : 'text-emerald-500'}`}>{c.status}</td>
                <td className="px-2 py-1.5 tabular-nums">{c.ms} ms</td>
                <td className="px-2 py-1.5">{c.email}<span className="block text-[10.5px] text-muted-foreground">{c.key}</span></td>
                <td className="px-2 py-1.5 font-mono text-[11px]">{c.ip}</td>
              </tr>
            ))}
            {!desk.visible.length ? <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">No API requests in this view.</td></tr> : null}
          </tbody>
        </table>
        <DeskPager desk={desk} />
      </div>
    </Panel>
  );
}

export type DomainDetailData = {
  operations: StaffOp[];
  sales: DomainSale[];
  subscription: { id: string; status: string; autoRenew: boolean; periodEnd: string | null; amountPaise: number } | null;
  invoices: Array<{ id: string; number: string; status: string; totalPaise: number; dueAt: string | null; paidAt: string | null; createdAt: string | null }>;
  tickets: Array<{ id: string; subject: string; status: string; priority: string; createdAt: string | null }>;
  economics: ExtensionEconomics | null;
  renewalQuotes: Array<{ years: number; paise: number; listPaise: number; costPaise: number }>;
};

export function DomainBilling({ detail }: { detail: DomainDetailData }) {
  const sum = sumSales(detail.sales);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Kpi label="Lifetime revenue" value={money(sum.netPaise)} hint={`${sum.orders} paid orders`} />
        <Kpi label="Lifetime cost" value={sum.costedOrders ? money(sum.costPaise) : '—'} />
        <Kpi label="Lifetime profit" value={sum.costedOrders ? money(sum.profitPaise) : '—'} hint={<Margin bps={sum.marginBps} />} />
        <Kpi label="Billing subscription" value={detail.subscription ? (detail.subscription.autoRenew ? 'On' : 'Off') : 'None'} hint={detail.subscription ? `Next bill ${day(detail.subscription.periodEnd)}` : 'Turn on renewal billing to create one'} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {detail.economics ? (
          <Panel title={`${detail.economics.tld} catalog pricing`}>
            <div className="grid grid-cols-3 gap-3">
              {(['register', 'renew', 'transfer'] as const).map((k) => <div key={k}><p className="mb-1 text-[11px] text-muted-foreground">{KIND[k]}</p><PriceCell line={detail.economics![k]} /></div>)}
            </div>
          </Panel>
        ) : null}
        <Panel title="Renewal prices for this customer">
          {detail.renewalQuotes.length ? (
            <table className="w-full text-[12.5px]">
              <thead className="text-[11px] text-muted-foreground"><tr>{['Term', 'Price', 'Cost', 'Profit'].map((h) => <th key={h} className="py-1 text-left font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-border/60">{detail.renewalQuotes.map((r) => (
                <tr key={r.years}><td className="py-1.5">{r.years}y</td>
                  <td className="tabular-nums">{money(r.paise)}{r.listPaise > r.paise ? <s className="ml-1 text-[11px] text-muted-foreground">{money(r.listPaise)}</s> : null}</td>
                  <td className="tabular-nums text-muted-foreground">{r.costPaise ? money(r.costPaise) : '—'}</td>
                  <td className="tabular-nums">{r.costPaise ? money(r.paise - r.costPaise) : '—'}</td></tr>
              ))}</tbody>
            </table>
          ) : <p className="text-[12.5px] text-muted-foreground">No renewal quote is available.</p>}
        </Panel>
      </div>
      <SalesTable rows={detail.sales} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Invoices">
          {detail.invoices.length ? detail.invoices.map((i) => (
            <Link key={i.id} href={`/admin/invoices/?q=${encodeURIComponent(i.number || i.id)}`} className="flex justify-between gap-2 border-b border-border/50 py-1.5 text-[12.5px] hover:text-primary">
              <span>{i.number || i.id.slice(0, 8)} <span className="text-muted-foreground">· {day(i.createdAt)}</span></span><span className="tabular-nums">{money(i.totalPaise)} · {i.status}</span>
            </Link>
          )) : <p className="text-[12.5px] text-muted-foreground">No invoices.</p>}
        </Panel>
        <Panel title="Support tickets">
          {detail.tickets.length ? detail.tickets.map((t) => (
            <Link key={t.id} href={`/admin/tickets/?q=${t.id}`} className="flex justify-between gap-2 border-b border-border/50 py-1.5 text-[12.5px] hover:text-primary">
              <span className="truncate">{t.subject}</span><span className="text-muted-foreground">{t.status}</span>
            </Link>
          )) : <p className="text-[12.5px] text-muted-foreground">No tickets linked to this domain.</p>}
        </Panel>
      </div>
    </div>
  );
}

export function DomainLifecycleControls({ d, busy, op }: {
  d: { id: string; domain: string; email: string; expires: string | null; renewalDate: string | null; nameservers: string[]; provider?: string; registrarStatus: string | null };
  busy: boolean;
  op: (name: string, payload?: Record<string, unknown>) => Promise<unknown>;
}) {
  const iso = (v: string | null) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString().slice(0, 10) : '');
  const [billing, setBilling] = useState(iso(d.renewalDate || d.expires));
  const [rec, setRec] = useState({ expires: iso(d.expires), provider: d.provider || 'namesilo', nameservers: d.nameservers.join(', '), note: '' });
  const [move, setMove] = useState({ email: '', reason: '' });
  const label = 'block space-y-1 text-[11.5px] text-muted-foreground';
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Customer reminder">
        <p className="mb-3 text-[12.5px] text-muted-foreground">Send a renewal reminder to {d.email || 'the customer'} in the portal and by email. Limited to once a day.</p>
        <button type="button" className={btn} disabled={busy} onClick={() => void op('remind', { serviceId: d.id })}>Send renewal reminder</button>
      </Panel>
      <Panel title="Next billing date">
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void op('billing-date', { serviceId: d.id, date: billing }); }}>
          <label className={label}><span>Date</span><input type="date" required className={`${ctl} block`} value={billing} onChange={(e) => setBilling(e.target.value)} /></label>
          {d.expires ? <button type="button" className={btn} onClick={() => setBilling(iso(d.expires))}>Match expiry</button> : null}
          <button type="submit" className={btnPrimary} disabled={busy}>Save</button>
        </form>
        <p className="mt-2 text-[11.5px] text-muted-foreground">Changes when the next renewal invoice is raised. The registrar expiry stays the same.</p>
      </Panel>
      <Panel title="Record a registration done outside VaultHost">
        <form className="space-y-2" onSubmit={(e) => {
          e.preventDefault();
          if (!window.confirm(`Mark ${d.domain} as registered until ${rec.expires}?`)) return;
          void op('record-registration', { serviceId: d.id, ...rec, nameservers: rec.nameservers.split(/[\s,]+/).filter(Boolean) });
        }}>
          <div className="grid grid-cols-2 gap-2">
            <label className={label}><span>Expiry date</span><input type="date" required className={`${ctl} block w-full`} value={rec.expires} onChange={(e) => setRec({ ...rec, expires: e.target.value })} /></label>
            <label className={label}><span>Registrar</span><input className={`${ctl} block w-full`} value={rec.provider} onChange={(e) => setRec({ ...rec, provider: e.target.value })} /></label>
          </div>
          <label className={label}><span>Nameservers (optional)</span><input className={`${ctl} block w-full`} placeholder="ns1.example.net, ns2.example.net" value={rec.nameservers} onChange={(e) => setRec({ ...rec, nameservers: e.target.value })} /></label>
          <label className={label}><span>Note</span><input className={`${ctl} block w-full`} value={rec.note} onChange={(e) => setRec({ ...rec, note: e.target.value })} /></label>
          <button type="submit" className={btn} disabled={busy}>Save and activate</button>
        </form>
      </Panel>
      <Panel title="Move to another customer">
        <form className="space-y-2" onSubmit={(e) => {
          e.preventDefault();
          if (!window.confirm(`Move ${d.domain} from ${d.email} to ${move.email}? Both customers will be notified.`)) return;
          void op('move-account', { serviceId: d.id, ...move }).then((r) => { if (r) setMove({ email: '', reason: '' }); });
        }}>
          <label className={label}><span>New owner email</span><input type="email" required className={`${ctl} block w-full`} value={move.email} onChange={(e) => setMove({ ...move, email: e.target.value })} /></label>
          <label className={label}><span>Reason</span><input required minLength={5} className={`${ctl} block w-full`} value={move.reason} onChange={(e) => setMove({ ...move, reason: e.target.value })} /></label>
          <button type="submit" className={btn} disabled={busy}>Move domain</button>
        </form>
      </Panel>
    </div>
  );
}

export function LinkDomainForm({ initial = '', busy, onLink, onClose }: { initial?: string; busy: boolean; onLink: (v: { domain: string; email: string; autoRenew: boolean }) => void; onClose: () => void }) {
  const [v, setV] = useState({ domain: initial, email: '', autoRenew: true });
  return (
    <form className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3" onSubmit={(e) => { e.preventDefault(); onLink(v); }}>
      <span className="w-full text-[12px] text-muted-foreground">Link a domain that is already in the selected registrar account to a customer. No charge is made.</span>
      <input required aria-label="Domain to link" className={`${ctl} min-w-[180px] flex-1`} placeholder="example.com" value={v.domain} onChange={(e) => setV({ ...v, domain: e.target.value })} />
      <input required type="email" aria-label="Owner email" className={`${ctl} min-w-[180px] flex-1`} placeholder="Customer email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
      <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" checked={v.autoRenew} onChange={(e) => setV({ ...v, autoRenew: e.target.checked })} />Renewal billing</label>
      <button type="submit" className={btnPrimary} disabled={busy}>Link domain</button>
      <button type="button" className={btn} onClick={onClose}>Cancel</button>
    </form>
  );
}
