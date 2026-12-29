'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Loader2, RefreshCw, ScrollText, Search } from 'lucide-react';
import { btn, ctl, downloadCsv, opsCall } from '../components/desk-kit';
import { DATE_RANGES, rangeBounds, relativeTime, rowsToCsv } from '@/lib/admin/deskFilters';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

type ActivityRow = {
  id: string;
  admin_email?: string | null;
  type?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string | null;
};
type Option = { value: string; count: number };
type Result = { data?: ActivityRow[]; total?: number; types?: Option[]; actors?: Option[] };

const SIZE = 50;

export default function AdminActivityPage() {
  const [result, setResult] = useState<Result>({});
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [actor, setActor] = useState('');
  const [range, setRange] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');
  const q = useDebouncedValue(query, 300);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) setQuery(initial);
  }, []);

  const params = useCallback(() => {
    const b = rangeBounds({ range, from, to });
    return {
      q, type, actor, dir,
      from: b && Number.isFinite(b[0]) ? new Date(b[0]).toISOString() : '',
      to: b && Number.isFinite(b[1]) ? new Date(b[1]).toISOString() : '',
    };
  }, [q, type, actor, dir, range, from, to]);

  useEffect(() => { setPage(0); }, [params]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const r = await opsCall<Result>('search-audit-log', { ...params(), limit: SIZE, offset: page * SIZE });
    if (r.ok) setResult(r.data);
    else setError(r.error || 'Failed to load activity log');
    setLoading(false);
  }, [params, page]);

  useEffect(() => { void load(); }, [load]);

  const exportCsv = async () => {
    const r = await opsCall<Result>('search-audit-log', { ...params(), limit: 1000, offset: 0 });
    if (!r.ok) { setError(r.error); return; }
    downloadCsv('audit-log', rowsToCsv(r.data.data || [], [
      { label: 'When', value: (x) => x.created_at }, { label: 'Actor', value: (x) => x.admin_email },
      { label: 'Type', value: (x) => x.type }, { label: 'Description', value: (x) => x.description },
      { label: 'Details', value: (x) => x.metadata },
    ]));
  };

  const rows = result.data || [];
  const total = result.total || 0;
  const pages = Math.max(1, Math.ceil(total / SIZE));
  const dirty = Boolean(query || type || actor || range !== 'all');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground"><ScrollText className="h-5 w-5 text-primary" />Audit log</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Every recorded staff action, searchable across the full history.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={btn} onClick={() => void exportCsv()} disabled={!total}><Download className="h-3.5 w-3.5" /> Export</button>
          <button type="button" className={btn} onClick={() => void load()}><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search description, actor, action, or record id" aria-label="Search audit log" className={`${ctl} w-full pl-8`} />
        </div>
        <select aria-label="Actor" value={actor} onChange={(e) => setActor(e.target.value)} className={ctl}>
          <option value="">All staff</option>
          {(result.actors || []).map((o) => <option key={o.value} value={o.value}>{o.value} ({o.count})</option>)}
        </select>
        <select aria-label="Action type" value={type} onChange={(e) => setType(e.target.value)} className={`${ctl} max-w-[220px]`}>
          <option value="">All actions</option>
          {(result.types || []).map((o) => <option key={o.value} value={o.value}>{o.value.replace(/_/g, ' ')} ({o.count})</option>)}
        </select>
        <select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value)} className={ctl}>
          {DATE_RANGES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </select>
        {range === 'custom' ? (
          <>
            <input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} className={ctl} />
            <input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} className={ctl} />
          </>
        ) : null}
        <select aria-label="Order" value={dir} onChange={(e) => setDir(e.target.value as 'asc' | 'desc')} className={ctl}>
          <option value="desc">Newest first</option>
          <option value="asc">Oldest first</option>
        </select>
        {dirty ? <button type="button" className="text-[12px] text-muted-foreground underline" onClick={() => { setQuery(''); setType(''); setActor(''); setRange('all'); setFrom(''); setTo(''); }}>Clear all</button> : null}
      </div>

      {error ? <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-500">{error}</div> : null}

      {loading && !rows.length ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : !rows.length ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center text-[13px] text-muted-foreground">
          {dirty ? 'No activity matches these filters.' : 'No activity recorded yet.'}
        </div>
      ) : (
        <div className={`overflow-hidden rounded-lg border border-border bg-background ${loading ? 'opacity-60' : ''}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2 font-medium">When</th>
                  <th className="px-4 py-2 font-medium">Actor</th>
                  <th className="px-4 py-2 font-medium">Action</th>
                  <th className="px-4 py-2 font-medium">Description</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const hasMeta = Boolean(row.metadata && Object.keys(row.metadata).length);
                  return (
                    <Fragment key={row.id}>
                      <tr className="border-b border-border/30 hover:bg-muted/10">
                        <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                          {row.created_at ? new Date(row.created_at).toLocaleString() : '—'}
                          <span className="block text-[10px]">{relativeTime(row.created_at)}</span>
                        </td>
                        <td className="px-4 py-2.5">
                          {row.admin_email ? <button type="button" className="hover:underline" onClick={() => setActor(row.admin_email!)}>{row.admin_email}</button> : '—'}
                        </td>
                        <td className="px-4 py-2.5">
                          <button type="button" onClick={() => setType(row.type || '')} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">{row.type || '—'}</button>
                        </td>
                        <td className="px-4 py-2.5">
                          {row.description || '—'}
                          {hasMeta ? <button type="button" aria-expanded={open === row.id} className="ml-2 text-[11px] text-primary underline" onClick={() => setOpen(open === row.id ? null : row.id)}>{open === row.id ? 'Hide' : 'Details'}</button> : null}
                        </td>
                      </tr>
                      {open === row.id ? (
                        <tr><td colSpan={4} className="bg-muted/20 px-4 py-2"><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{JSON.stringify(row.metadata, null, 2)}</pre></td></tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-3 py-2 text-[12px] text-muted-foreground">
            <span>{page * SIZE + 1}–{Math.min(total, (page + 1) * SIZE)} of {total.toLocaleString('en-IN')}</span>
            <div className="flex items-center gap-2">
              <button type="button" className={`${btn} h-7 px-1.5`} aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft className="h-3.5 w-3.5" /></button>
              <span>{page + 1} / {pages}</span>
              <button type="button" className={`${btn} h-7 px-1.5`} aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
