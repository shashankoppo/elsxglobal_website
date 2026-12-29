'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Bookmark, ChevronLeft, ChevronRight, Download, Flag, Search, SlidersHorizontal, X } from 'lucide-react';
import { adminFetch } from './admin-fetch';
import {
  DATE_RANGES, EMPTY_FILTERS, activeFilterCount, applyDeskFilters, facetOptions, inferDesk, normalizeFilters, rowsToCsv,
  type DeskFilterState, type Facet, type Row, type SortOption,
} from '@/lib/admin/deskFilters';

export const ctl = 'h-8 rounded-md border border-border bg-background px-2 text-[12.5px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary';
export const btn = 'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[12.5px] font-medium text-foreground hover:bg-muted/60 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap';
export const btnPrimary = 'inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-[12.5px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap';

export async function opsCall<T = Record<string, unknown>>(action: string, payload?: Record<string, unknown>): Promise<{ ok: boolean; data: T; error: string }> {
  try {
    const res = await adminFetch(action, payload);
    const data = (await res.json().catch(() => ({}))) as T & { error?: unknown };
    const error = res.ok ? '' : typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
    return { ok: res.ok, data, error };
  } catch {
    return { ok: false, data: {} as T, error: 'Connection lost. Try again.' };
  }
}

export function downloadCsv(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export type RecordMeta = { entity_id: string; tags: string[]; owner_email: string; flagged: boolean };

export function useRecordMeta(entity: string) {
  const [meta, setMeta] = useState<Map<string, RecordMeta>>(new Map());
  const load = useCallback(async () => {
    const r = await opsCall<{ data?: RecordMeta[] }>('list-record-ops', { entity });
    if (r.ok) setMeta(new Map((r.data.data || []).map((m) => [m.entity_id, m])));
  }, [entity]);
  useEffect(() => {
    void load();
    const onChange = (e: Event) => { if ((e as CustomEvent<string>).detail === entity) void load(); };
    window.addEventListener('admin-record-ops', onChange);
    return () => window.removeEventListener('admin-record-ops', onChange);
  }, [entity, load]);
  return meta;
}

export function metaFacet<T>(meta: Map<string, RecordMeta>, id: (r: T) => unknown): Facet<T> {
  const tags = [...new Set([...meta.values()].flatMap((m) => m.tags || []))].sort();
  return {
    key: 'tag',
    label: 'Tag',
    value: (r) => (meta.get(String(id(r)))?.tags || []).join(','),
    options: [{ value: '__flagged', label: 'Flagged' }, ...tags.map((t) => ({ value: t, label: t }))],
    match: (r, chosen) => {
      const m = meta.get(String(id(r)));
      if (!m) return false;
      return chosen === '__flagged' ? m.flagged : (m.tags || []).includes(chosen);
    },
  };
}

export function RecordTags({ meta }: { meta?: RecordMeta }) {
  if (!meta || (!meta.flagged && !meta.tags?.length && !meta.owner_email)) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-1">
      {meta.flagged ? <Flag className="h-3 w-3 text-red-500" aria-label="Flagged" /> : null}
      {(meta.tags || []).map((t) => <span key={t} className="rounded bg-primary/10 px-1.5 text-[10px] text-primary">{t}</span>)}
      {meta.owner_email ? <span className="text-[10px] text-muted-foreground">@{meta.owner_email.split('@')[0]}</span> : null}
    </span>
  );
}

type DeskConfig<T> = {
  desk: string;
  date?: (r: T) => unknown;
  dateLabel?: string;
  amount?: (r: T) => unknown;
  amountLabel?: string;
  /** Hide the summed amount when adding the values up has no meaning. */
  noTotal?: boolean;
  facets?: Facet<T>[];
  sorts?: SortOption<T>[];
  columns?: Array<{ label: string; value: (r: T) => unknown }>;
  /** Rows used to build facet choices, when the list itself is already narrowed. */
  source?: T[];
  /** Keep filters out of the URL when several desks share a page. */
  local?: boolean;
};

export function useDesk<T = Row>(rows: T[], cfg: DeskConfig<T>) {
  const [filters, setFilters] = useState<DeskFilterState>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const ready = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = cfg.local ? null : params.get('f');
    if (raw) {
      try { setFilters(normalizeFilters(JSON.parse(raw))); } catch { /* ignore malformed link */ }
    }
    try {
      const saved = Number(window.localStorage.getItem('admin-page-size'));
      if ([10, 25, 50, 100].includes(saved)) setSize(saved);
    } catch { /* storage blocked */ }
    ready.current = true;
  }, []);

  useEffect(() => {
    if (!ready.current) return;
    if (cfg.local) { setPage(1); return; }
    const url = new URL(window.location.href);
    const isEmpty = JSON.stringify(filters) === JSON.stringify(EMPTY_FILTERS);
    if (isEmpty) url.searchParams.delete('f');
    else {
      const compact = Object.fromEntries(Object.entries(filters).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(EMPTY_FILTERS[k as keyof DeskFilterState])));
      url.searchParams.set('f', JSON.stringify(compact));
    }
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url.href);
    setPage(1);
  }, [filters, cfg.local]);

  const filtered = applyDeskFilters(rows, filters, cfg);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * size, current * size);

  return {
    cfg, rows, filters, setFilters, filtered, visible,
    page: current, pages, size, setPage,
    setSize: (n: number) => {
      setSize(n);
      setPage(1);
      try { window.localStorage.setItem('admin-page-size', String(n)); } catch { /* storage blocked */ }
    },
    reset: () => setFilters(EMPTY_FILTERS),
    exportCsv: (subset?: T[]) => {
      if (cfg.columns) downloadCsv(cfg.desk, rowsToCsv(subset || filtered, cfg.columns));
    },
  };
}

export type Desk<T> = ReturnType<typeof useDesk<T>>;

/** Filtering, sorting, paging, and export inferred from the rows of a list desk. */
export function useAutoDesk<T>(rows: T[], desk: string, opts: { skip?: string[]; source?: T[]; local?: boolean; search?: boolean } = {}) {
  const [query, setQuery] = useState('');
  const base = opts.source || rows;
  const skipKey = (opts.skip || []).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inferred = useMemo(() => inferDesk(base, opts.skip), [base, skipKey]);
  const { search, ...cfg } = inferred;
  const list = opts.search !== false && query ? rows.filter((r) => search(r, query)) : rows;
  const d = useDesk(list, { ...cfg, desk, source: base, local: opts.local });
  return Object.assign(d, { query, setQuery });
}

export function AutoToolbar<T>({ desk, placeholder = 'Search', query, onQuery, ...rest }: {
  desk: ReturnType<typeof useAutoDesk<T>>;
  placeholder?: string;
  query?: string;
  onQuery?: (v: string) => void;
  status?: string;
  onStatus?: (v: string) => void;
  statuses?: Array<string | { value: string; label: string }>;
  statusLabel?: string;
  noSearch?: boolean;
  children?: ReactNode;
}) {
  if (!(desk.cfg.source || desk.rows).length) return null;
  return (
    <div className="px-2 py-2">
      <DeskToolbar desk={desk} query={query ?? desk.query} onQuery={onQuery ?? desk.setQuery} placeholder={placeholder} {...rest} />
      {!desk.filtered.length ? <p className="pt-2 text-[12px] text-muted-foreground">No records match these filters.</p> : null}
    </div>
  );
}

type SavedView = { id: string; name: string; state: { filters?: unknown; q?: string; status?: string } };

export function DeskToolbar<T>({
  desk, query = '', onQuery = () => undefined, placeholder = 'Search', status, onStatus, statuses, statusLabel = 'All statuses', presets, children, noSearch,
}: {
  desk: Desk<T>;
  query?: string;
  onQuery?: (v: string) => void;
  placeholder?: string;
  /** Hide the search box when the page already has one. */
  noSearch?: boolean;
  status?: string;
  onStatus?: (v: string) => void;
  statuses?: Array<string | { value: string; label: string }>;
  statusLabel?: string;
  presets?: Array<{ label: string; status?: string; filters?: Partial<DeskFilterState> }>;
  children?: ReactNode;
}) {
  const { cfg, filters, setFilters } = desk;
  const [open, setOpen] = useState(false);
  const [views, setViews] = useState<SavedView[]>([]);
  const [viewsOpen, setViewsOpen] = useState(false);
  const [viewName, setViewName] = useState('');
  const [viewErr, setViewErr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const viewsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void opsCall<{ data?: SavedView[] }>('list-saved-views', { desk: cfg.desk }).then((r) => { if (r.ok) setViews(r.data.data || []); });
  }, [cfg.desk]);

  useEffect(() => {
    if (noSearch) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || t?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [noSearch]);

  useEffect(() => {
    if (!viewsOpen) return;
    const close = (e: MouseEvent) => { if (!viewsRef.current?.contains(e.target as Node)) setViewsOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [viewsOpen]);

  const source = cfg.source || desk.rows;
  const facets = (cfg.facets || []).map((f) => ({ f, options: facetOptions(source, f) }));
  const count = activeFilterCount(filters);
  const set = (patch: Partial<DeskFilterState>) => setFilters({ ...filters, ...patch });
  const setFacet = (key: string, value: string) => {
    const next = { ...filters.facets };
    if (value) next[key] = value; else delete next[key];
    set({ facets: next });
  };
  const clearAll = () => { desk.reset(); onQuery(''); onStatus?.('all'); };
  const dirty = count > 0 || Boolean(query) || (status !== undefined && status !== 'all');

  const saveView = async () => {
    const r = await opsCall<{ data?: SavedView }>('save-saved-view', { desk: cfg.desk, name: viewName, state: { filters, q: query, status } });
    if (!r.ok || !r.data.data) { setViewErr(r.error || 'Could not save view'); return; }
    const v = r.data.data;
    setViews((prev) => [...prev.filter((x) => x.id !== v.id), v].sort((a, b) => a.name.localeCompare(b.name)));
    setViewName('');
    setViewErr('');
  };

  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.range !== 'all') {
    const label = filters.range === 'custom' ? `${filters.from || '…'} → ${filters.to || '…'}` : DATE_RANGES.find((d) => d.value === filters.range)?.label;
    chips.push({ key: 'range', label: `${cfg.dateLabel || 'Date'}: ${label}`, clear: () => set({ range: 'all', from: '', to: '' }) });
  }
  for (const { f, options } of facets) {
    const v = filters.facets[f.key];
    if (v) chips.push({ key: f.key, label: `${f.label}: ${options.find((o) => o.value === v)?.label || v}`, clear: () => setFacet(f.key, '') });
  }
  if (filters.min !== '' || filters.max !== '') {
    chips.push({ key: 'amount', label: `${cfg.amountLabel || 'Amount'}: ${filters.min || '0'} – ${filters.max || 'any'}`, clear: () => set({ min: '', max: '' }) });
  }

  const hasPanel = facets.length > 0 || Boolean(cfg.amount);
  const total = cfg.amount && !cfg.noTotal ? desk.filtered.reduce((s, r) => s + (Number(cfg.amount!(r)) || 0), 0) : null;

  return (
    <div className="space-y-2">
      {presets?.length ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick views">
          {presets.map((p) => {
            const next = normalizeFilters(p.filters || {});
            const on = (p.status || 'all') === (status || 'all') && JSON.stringify(next) === JSON.stringify(filters);
            return (
              <button key={p.label} type="button" aria-pressed={on}
                onClick={() => { setFilters(next); onStatus?.(p.status || 'all'); }}
                className={`rounded-full border px-2.5 py-0.5 text-[11.5px] ${on ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                {p.label}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {noSearch ? null : <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input ref={inputRef} value={query} onChange={(e) => onQuery(e.target.value)} placeholder={placeholder} aria-label={placeholder}
            className={`${ctl} w-full pl-8 pr-7`} />
          {!query ? <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border px-1 text-[10px] text-muted-foreground">/</kbd> : null}
        </div>}
        {statuses && onStatus ? (
          <select aria-label="Status" value={status} onChange={(e) => onStatus(e.target.value)} className={ctl}>
            <option value="all">{statusLabel}</option>
            {statuses.map((s) => {
              const o = typeof s === 'string' ? { value: s, label: s.replace(/_/g, ' ') } : s;
              return <option key={o.value} value={o.value}>{o.label}</option>;
            })}
          </select>
        ) : null}
        {cfg.date ? (
          <select aria-label={cfg.dateLabel || 'Date range'} value={filters.range} onChange={(e) => set({ range: e.target.value })} className={ctl}>
            {DATE_RANGES.map((d) => <option key={d.value} value={d.value}>{d.value === 'all' ? `${cfg.dateLabel || 'Date'}: any time` : d.label}</option>)}
          </select>
        ) : null}
        {filters.range === 'custom' ? (
          <>
            <input type="date" aria-label="From date" value={filters.from} onChange={(e) => set({ from: e.target.value })} className={ctl} />
            <input type="date" aria-label="To date" value={filters.to} onChange={(e) => set({ to: e.target.value })} className={ctl} />
          </>
        ) : null}
        {hasPanel ? (
          <button type="button" className={btn} aria-expanded={open} onClick={() => setOpen(!open)}>
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filters{count ? ` (${count})` : ''}
          </button>
        ) : null}
        {cfg.sorts?.length ? (
          <div className="flex">
            <select aria-label="Sort by" value={filters.sort} className={`${ctl} rounded-r-none`}
              onChange={(e) => { const s = cfg.sorts!.find((x) => x.key === e.target.value); set({ sort: e.target.value, dir: s?.dir || 'desc' }); }}>
              <option value="">Default order</option>
              {cfg.sorts.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
            <button type="button" className={`${btn} -ml-px rounded-l-none px-2`} disabled={!filters.sort}
              aria-label={filters.dir === 'asc' ? 'Sort descending' : 'Sort ascending'}
              onClick={() => set({ dir: filters.dir === 'asc' ? 'desc' : 'asc' })}>
              {filters.dir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        ) : null}
        <div className="relative" ref={viewsRef}>
          <button type="button" className={btn} aria-expanded={viewsOpen} onClick={() => setViewsOpen(!viewsOpen)}>
            <Bookmark className="h-3.5 w-3.5" /> Views{views.length ? ` (${views.length})` : ''}
          </button>
          {viewsOpen ? (
            <div className="absolute right-0 z-40 mt-1 w-64 space-y-2 rounded-lg border border-border bg-background p-2 shadow-xl">
              {views.length ? views.map((v) => (
                <div key={v.id} className="flex items-center gap-1">
                  <button type="button" className="flex-1 truncate rounded px-2 py-1 text-left text-[12.5px] hover:bg-muted"
                    onClick={() => { setFilters(normalizeFilters(v.state?.filters)); onQuery(v.state?.q || ''); onStatus?.(v.state?.status || 'all'); setViewsOpen(false); }}>
                    {v.name}
                  </button>
                  <button type="button" aria-label={`Delete view ${v.name}`} className="rounded p-1 text-muted-foreground hover:text-red-500"
                    onClick={async () => { const r = await opsCall('delete-saved-view', { id: v.id }); if (r.ok) setViews((p) => p.filter((x) => x.id !== v.id)); else setViewErr(r.error); }}>
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )) : <p className="px-1 text-[12px] text-muted-foreground">Save the current filters as a view.</p>}
              <form className="flex gap-1 border-t border-border pt-2" onSubmit={(e) => { e.preventDefault(); void saveView(); }}>
                <input value={viewName} onChange={(e) => setViewName(e.target.value)} placeholder="View name" aria-label="View name" maxLength={60} className={`${ctl} min-w-0 flex-1`} />
                <button type="submit" className={btn} disabled={!viewName.trim()}>Save</button>
              </form>
              {viewErr ? <p className="text-[11px] text-red-500">{viewErr}</p> : null}
            </div>
          ) : null}
        </div>
        {cfg.columns ? (
          <button type="button" className={btn} onClick={() => desk.exportCsv()} disabled={!desk.filtered.length} title="Export the filtered rows">
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        ) : null}
        {children}
      </div>

      {open && hasPanel ? (
        <div className="grid gap-3 rounded-lg border border-border bg-muted/10 p-3 sm:grid-cols-2 lg:grid-cols-4">
          {facets.filter(({ f, options }) => options.length > 0 || filters.facets[f.key]).map(({ f, options }) => (
            <label key={f.key} className="space-y-1 text-[11px] font-medium text-muted-foreground">
              <span>{f.label}</span>
              <select value={filters.facets[f.key] || ''} onChange={(e) => setFacet(f.key, e.target.value)} className={`${ctl} block w-full`}>
                <option value="">Any</option>
                {filters.facets[f.key] && !options.some((o) => o.value === filters.facets[f.key]) ? <option value={filters.facets[f.key]}>{filters.facets[f.key]}</option> : null}
                {options.map((o) => <option key={o.value} value={o.value}>{o.label} ({o.count})</option>)}
              </select>
            </label>
          ))}
          {cfg.amount ? (
            <div className="space-y-1 text-[11px] font-medium text-muted-foreground">
              <span>{cfg.amountLabel || 'Amount'}</span>
              <div className="flex gap-1">
                <input type="number" inputMode="decimal" aria-label="Minimum" placeholder="Min" value={filters.min} onChange={(e) => set({ min: e.target.value })} className={`${ctl} w-full min-w-0`} />
                <input type="number" inputMode="decimal" aria-label="Maximum" placeholder="Max" value={filters.max} onChange={(e) => set({ max: e.target.value })} className={`${ctl} w-full min-w-0`} />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
        <span className="tabular-nums">
          {desk.filtered.length.toLocaleString('en-IN')} result{desk.filtered.length === 1 ? '' : 's'}
          {total !== null ? ` · ${cfg.amountLabel || 'Total'} ₹${total.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : ''}
        </span>
        {chips.map((c) => (
          <button key={c.key} type="button" onClick={c.clear} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-foreground hover:bg-muted/70" aria-label={`Remove filter ${c.label}`}>
            {c.label} <X className="h-3 w-3" />
          </button>
        ))}
        {dirty ? <button type="button" className="ml-1 underline hover:text-foreground" onClick={clearAll}>Clear all</button> : null}
      </div>
    </div>
  );
}

export function DeskPager<T>({ desk }: { desk: Desk<T> }) {
  const n = desk.filtered.length;
  if (!n) return null;
  const from = (desk.page - 1) * desk.size + 1;
  const to = Math.min(n, desk.page * desk.size);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 px-3 py-2 text-[12px] text-muted-foreground">
      <span className="tabular-nums">{from}–{to} of {n.toLocaleString('en-IN')}</span>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5">Rows
          <select value={desk.size} onChange={(e) => desk.setSize(Number(e.target.value))} className={`${ctl} h-7`}>
            {[10, 25, 50, 100].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <button type="button" className={`${btn} h-7 px-1.5`} aria-label="Previous page" disabled={desk.page <= 1} onClick={() => desk.setPage(desk.page - 1)}><ChevronLeft className="h-3.5 w-3.5" /></button>
        <span className="tabular-nums">{desk.page} / {desk.pages}</span>
        <button type="button" className={`${btn} h-7 px-1.5`} aria-label="Next page" disabled={desk.page >= desk.pages} onClick={() => desk.setPage(desk.page + 1)}><ChevronRight className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

export function BulkBar({ count, onClear, children, busy }: { count: number; onClear: () => void; children: ReactNode; busy?: boolean }) {
  if (!count) return null;
  return (
    <div role="region" aria-label="Bulk actions" className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-background px-3 py-2 text-[12.5px] shadow-sm">
      <span className="font-medium">{count} selected</span>
      {busy ? <span className="text-muted-foreground">Working…</span> : children}
      <button type="button" className="ml-auto text-muted-foreground underline" onClick={onClear}>Clear selection</button>
    </div>
  );
}

export async function runEach(ids: string[], fn: (id: string) => Promise<boolean>) {
  let done = 0;
  for (const id of ids) if (await fn(id)) done += 1;
  return { done, failed: ids.length - done };
}

export function useSelection() {
  const [ids, setIds] = useState<string[]>([]);
  return useMemo(() => ({
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => setIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])),
    set: setIds,
    clear: () => setIds([]),
  }), [ids]);
}

export function SelectAll({ all, ids, onChange }: { all: string[]; ids: string[]; onChange: (ids: string[]) => void }) {
  const every = all.length > 0 && all.every((id) => ids.includes(id));
  return (
    <input type="checkbox" aria-label="Select all on this page" checked={every}
      onChange={(e) => onChange(e.target.checked ? [...new Set([...ids, ...all])] : ids.filter((id) => !all.includes(id)))} />
  );
}
