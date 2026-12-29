'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Copy, Download, Loader2, RefreshCw } from 'lucide-react';
import { btn, ctl, downloadCsv, opsCall } from './desk-kit';
import { BarChart, RangePicker, ServerPager, type RangeValue } from './report-kit';
import { relativeTime, rowsToCsv } from '@/lib/admin/deskFilters';
import { REPORT_RANGES } from '@/lib/admin/reportRange';
import { canPerformAdminAction, type AdminRole } from '@/lib/billing/adminPrivilege';

type Source = { id: string; label: string; group: string; href: string };
type Entry = { id: string; at: string; kind: string; status: string; actor: string; target: string; message: string; ip: string; failed: boolean; detail: unknown };
type Facet = Array<{ value: string; count: number }>;
type Result = { sources: Source[]; source: string; rows: Entry[]; total: number; errors: number; facets: { kind: Facet; status: Facet; actor: Facet }; timeline: Array<{ t: string; total: number; errors: number }>; grain: string };
type Count = { id: string; total: number | null; errors: number | null };

const EMPTY = { kind: '', status: '', actor: '' };

export function LogExplorer({ role, showToast }: { role: AdminRole; showToast: (t: 'success' | 'error', m: string) => void }) {
  const [source, setSource] = useState('');
  const [range, setRange] = useState<RangeValue>({ range: '7d', from: '', to: '' });
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [f, setF] = useState(EMPTY);
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [dir, setDir] = useState<'desc' | 'asc'>('desc');
  const [offset, setOffset] = useState(0);
  const [size, setSize] = useState(50);
  const [live, setLive] = useState(false);
  const [data, setData] = useState<Result | null>(null);
  const [counts, setCounts] = useState<Map<string, Count>>(new Map());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setSource(p.get('source') || '');
    const r = p.get('range');
    if (r && REPORT_RANGES.some((x) => x.key === r)) setRange({ range: r as RangeValue['range'], from: p.get('from') || '', to: p.get('to') || '' });
    const s = p.get('q') || '';
    setQ(s); setQuery(s);
    setErrorsOnly(p.get('errors') === '1');
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    const put = (k: string, v: string) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
    put('source', source); put('range', range.range === '7d' ? '' : range.range);
    put('from', range.range === 'custom' ? range.from : ''); put('to', range.range === 'custom' ? range.to : '');
    put('q', query); put('errors', errorsOnly ? '1' : '');
    window.history.replaceState(window.history.state, '', url.href);
  }, [ready, source, range, query, errorsOnly]);

  useEffect(() => { const t = setTimeout(() => { setQuery(q); setOffset(0); }, 350); return () => clearTimeout(t); }, [q]);

  const payload = useCallback(() => ({ source, ...range, q: query, ...f, errorsOnly, dir }), [source, range, query, f, errorsOnly, dir]);
  const load = useCallback(async () => {
    const id = ++seq.current;
    setBusy(true);
    const r = await opsCall<{ data: Result }>('search-platform-logs', { ...payload(), limit: size, offset });
    if (id !== seq.current) return;
    setBusy(false);
    if (r.ok && r.data.data) { setData(r.data.data); setError(''); } else setError(r.error || 'Logs could not be loaded.');
  }, [payload, size, offset]);
  useEffect(() => { if (ready) void load(); }, [ready, load]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => { if (!document.hidden) void load(); }, 15_000);
    return () => clearInterval(t);
  }, [live, load]);
  useEffect(() => {
    if (!ready) return;
    void opsCall<{ data: { counts: Count[] } }>('search-platform-logs', { summary: true, ...range }).then((r) => {
      if (r.ok && r.data.data) setCounts(new Map(r.data.data.counts.map((c) => [c.id, c])));
    });
  }, [ready, range]);

  const sources = data?.sources || [];
  const current = sources.find((s) => s.id === (data?.source || source));
  const groups = [...new Set(sources.map((s) => s.group))];
  const choose = (id: string) => { setSource(id); setF(EMPTY); setOffset(0); setOpen(null); };
  const filter = (k: keyof typeof EMPTY, v: string) => { setF((x) => ({ ...x, [k]: v })); setOffset(0); };
  const select = (k: keyof typeof EMPTY, label: string) => (
    <select aria-label={label} className={`${ctl} max-w-[200px]`} value={f[k]} onChange={(e) => filter(k, e.target.value)}>
      <option value="">{label}: all</option>
      {f[k] && !data?.facets[k].some((o) => o.value === f[k]) ? <option value={f[k]}>{f[k]}</option> : null}
      {(data?.facets[k] || []).map((o) => <option key={o.value} value={o.value}>{o.value.replace(/_/g, ' ')} ({o.count})</option>)}
    </select>
  );
  const exportCsv = async () => {
    const r = await opsCall<{ data: Result }>('search-platform-logs', { ...payload(), limit: 1000, offset: 0 });
    if (!r.ok) { showToast('error', r.error); return; }
    downloadCsv(`logs-${r.data.data.source}`, rowsToCsv(r.data.data.rows, (['at', 'kind', 'status', 'actor', 'target', 'message', 'ip', 'id'] as const).map((k) => ({ label: k, value: (e: Entry) => e[k] }))));
  };
  const retry = async (e: Entry) => {
    const [action, body] = data?.source === 'jobs' ? ['process-orchestration-batch', { jobId: e.id }] : ['retry-mail-outbox', { outboxId: e.id }];
    const r = await opsCall(action, body);
    showToast(r.ok ? 'success' : 'error', r.ok ? 'Retry started' : r.error);
    if (r.ok) void load();
  };
  const canRetry = (e: Entry) => e.failed && ((data?.source === 'jobs' && canPerformAdminAction(role, 'process-orchestration-batch')) || (data?.source === 'mail' && canPerformAdminAction(role, 'retry-mail-outbox')));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">Log explorer</h1>
          <p className="text-[12.5px] text-muted-foreground">Search security, billing, domain, job, and messaging events. Secrets and message bodies are hidden.</p>
        </div>
        <RangePicker value={range} onChange={(v) => { setRange(v); setOffset(0); }} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[230px_1fr]">
        <nav aria-label="Log sources" className="h-fit space-y-3 rounded-xl border border-border p-2">
          {groups.map((g) => (
            <div key={g}>
              <p className="px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
              {sources.filter((s) => s.group === g).map((s) => {
                const c = counts.get(s.id);
                return (
                  <button key={s.id} type="button" aria-current={current?.id === s.id} onClick={() => choose(s.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] ${current?.id === s.id ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-muted/60'}`}>
                    <span className="truncate">{s.label}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {c?.errors ? <span className="mr-1 text-red-500">{c.errors.toLocaleString('en-IN')}</span> : null}
                      {c?.total == null ? '' : c.total.toLocaleString('en-IN')}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          {!sources.length ? <p className="p-2 text-[12px] text-muted-foreground">{error ? 'Unavailable' : 'Loading…'}</p> : null}
        </nav>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Search logs" className={`${ctl} min-w-[220px] flex-1`} placeholder="Search events, people, targets, IPs, or an ID" value={q} onChange={(e) => setQ(e.target.value)} />
            {select('kind', 'Event')}
            {select('status', 'Status')}
            {select('actor', 'Actor')}
            <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" checked={errorsOnly} onChange={(e) => { setErrorsOnly(e.target.checked); setOffset(0); }} />Errors only</label>
            <select aria-label="Order" className={ctl} value={dir} onChange={(e) => { setDir(e.target.value as 'asc' | 'desc'); setOffset(0); }}><option value="desc">Newest first</option><option value="asc">Oldest first</option></select>
            <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />Live</label>
            <button type="button" className={btn} onClick={() => void load()} aria-label="Refresh logs"><RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /></button>
            <button type="button" className={btn} onClick={() => void exportCsv()} disabled={!data?.total} title="Export up to 1,000 matching events"><Download className="h-3.5 w-3.5" />Export</button>
          </div>
          {error ? <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></div> : null}
          {data ? (
            <>
              <div className="rounded-xl border border-border p-3">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span><strong>{current?.label}</strong> · {data.total.toLocaleString('en-IN')} events{data.errors ? <span className="text-red-500"> · {data.errors.toLocaleString('en-IN')} errors</span> : null}</span>
                  <span className="flex gap-3">
                    {q || errorsOnly || f.kind || f.status || f.actor ? <button type="button" className="text-muted-foreground underline" onClick={() => { setQ(''); setF(EMPTY); setErrorsOnly(false); setOffset(0); }}>Clear filters</button> : null}
                    {current?.href ? <Link href={current.href} className="text-primary hover:underline">Open desk</Link> : null}
                  </span>
                </div>
                <BarChart points={data.timeline.map((p) => ({ t: p.t, value: p.total, part: p.errors }))} grain={data.grain} height={70} />
              </div>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-[12px]">
                  <thead className="bg-muted/40 text-[11px] text-muted-foreground"><tr>{['Time', 'Event', 'Status', 'Actor', 'Target', 'Message'].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-border/50">
                    {data.rows.map((e) => (
                      <tr key={e.id} className={`cursor-pointer align-top hover:bg-muted/30 ${open === e.id ? 'bg-muted/30' : ''}`} onClick={() => setOpen(open === e.id ? null : e.id)}>
                        <td className="whitespace-nowrap px-3 py-2 text-muted-foreground" title={new Date(e.at).toLocaleString('en-IN')}>{relativeTime(e.at)}</td>
                        <td className="px-3 py-2 font-medium">{e.kind.replace(/_/g, ' ')}</td>
                        <td className={`px-3 py-2 ${e.failed ? 'text-red-500' : 'text-muted-foreground'}`}>{e.status.replace(/_/g, ' ')}</td>
                        <td className="max-w-[180px] truncate px-3 py-2">{e.actor || '—'}</td>
                        <td className="max-w-[200px] truncate px-3 py-2">{e.target || '—'}</td>
                        <td className="max-w-[460px] px-3 py-2 text-muted-foreground">
                          <span className={open === e.id ? 'whitespace-pre-wrap break-words text-foreground' : 'line-clamp-1'}>{e.message || '—'}</span>
                          {open === e.id ? (
                            <div className="mt-2 space-y-2 text-[11.5px]" onClick={(ev) => ev.stopPropagation()}>
                              <p>{new Date(e.at).toLocaleString('en-IN')}{e.ip ? ` · IP ${e.ip}` : ''} · ID {e.id}</p>
                              {e.detail ? <pre className="max-h-64 overflow-auto rounded bg-muted/50 p-2 text-[11px] text-foreground">{JSON.stringify(e.detail, null, 2)}</pre> : null}
                              <div className="flex flex-wrap gap-1.5">
                                <button type="button" className={`${btn} h-7`} onClick={() => { void navigator.clipboard?.writeText(JSON.stringify(e, null, 2)); showToast('success', 'Copied'); }}><Copy className="h-3 w-3" />Copy</button>
                                {e.kind ? <button type="button" className={`${btn} h-7`} onClick={() => filter('kind', e.kind)}>Only this event</button> : null}
                                {e.actor ? <button type="button" className={`${btn} h-7`} onClick={() => filter('actor', e.actor)}>Only this actor</button> : null}
                                {e.target ? <button type="button" className={`${btn} h-7`} onClick={() => setQ(e.target)}>Find this target</button> : null}
                                {canRetry(e) ? <button type="button" className={`${btn} h-7`} onClick={() => void retry(e)}>Retry</button> : null}
                              </div>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                    {!data.rows.length ? <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No events match these filters.</td></tr> : null}
                  </tbody>
                </table>
                <ServerPager total={data.total} offset={offset} size={size} onOffset={setOffset} onSize={(n) => { setSize(n); setOffset(0); }} />
              </div>
            </>
          ) : !error ? <div className="flex h-40 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin" /></div> : null}
        </div>
      </div>
    </div>
  );
}
