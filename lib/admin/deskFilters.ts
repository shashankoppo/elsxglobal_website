/** Shared filtering, sorting, and CSV helpers for admin desks. */

export type Row = Record<string, unknown>;

export type Facet<T = Row> = {
  key: string;
  label: string;
  value: (row: T) => unknown;
  /** Fixed choices. Without them, choices come from the loaded rows. */
  options?: Array<{ value: string; label: string }>;
  /** Custom matcher for a chosen value. */
  match?: (row: T, chosen: string) => boolean;
};

export type SortOption<T = Row> = {
  key: string;
  label: string;
  value: (row: T) => unknown;
  dir?: 'asc' | 'desc';
};

export type DeskFilterState = {
  range: string;
  from: string;
  to: string;
  facets: Record<string, string>;
  min: string;
  max: string;
  sort: string;
  dir: 'asc' | 'desc';
};

export const EMPTY_FILTERS: DeskFilterState = {
  range: 'all', from: '', to: '', facets: {}, min: '', max: '', sort: '', dir: 'desc',
};

export const DATE_RANGES = [
  { value: 'all', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'month', label: 'This month' },
  { value: 'lastmonth', label: 'Last month' },
  { value: 'custom', label: 'Custom range' },
];

const DAY = 86_400_000;

export function toTime(v: unknown): number {
  if (!v) return NaN;
  return new Date(String(v)).getTime();
}

export function rangeBounds(state: Pick<DeskFilterState, 'range' | 'from' | 'to'>, now = new Date()): [number, number] | null {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  switch (state.range) {
    case 'today': return [start, Infinity];
    case 'yesterday': return [new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime(), start - 1];
    case '7d': return [now.getTime() - 7 * DAY, Infinity];
    case '30d': return [now.getTime() - 30 * DAY, Infinity];
    case '90d': return [now.getTime() - 90 * DAY, Infinity];
    case 'month': return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), Infinity];
    case 'lastmonth': return [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime() - 1];
    case 'custom': {
      if (!state.from && !state.to) return null;
      const a = state.from ? new Date(`${state.from}T00:00:00`).getTime() : -Infinity;
      const b = state.to ? new Date(`${state.to}T23:59:59.999`).getTime() : Infinity;
      return [a, b];
    }
    default: return null;
  }
}

export function facetValue(v: unknown): string {
  return v === null || v === undefined ? '' : String(v).trim();
}

export function facetOptions<T>(rows: T[], facet: Facet<T>): Array<{ value: string; label: string; count: number }> {
  if (facet.options) {
    return facet.options.map((o) => ({
      ...o,
      count: rows.filter((r) => (facet.match ? facet.match(r, o.value) : facetValue(facet.value(r)) === o.value)).length,
    }));
  }
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = facetValue(facet.value(r));
    if (v) counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 80)
    .map(([value, count]) => ({ value, label: value.replace(/_/g, ' '), count }));
}

export function applyDeskFilters<T>(
  rows: T[],
  state: DeskFilterState,
  cfg: { date?: (r: T) => unknown; amount?: (r: T) => unknown; facets?: Facet<T>[]; sorts?: SortOption<T>[] },
  now = new Date(),
): T[] {
  const bounds = cfg.date ? rangeBounds(state, now) : null;
  const active = (cfg.facets || []).filter((f) => state.facets[f.key]);
  const min = state.min !== '' && Number.isFinite(Number(state.min)) ? Number(state.min) : null;
  const max = state.max !== '' && Number.isFinite(Number(state.max)) ? Number(state.max) : null;
  const out = rows.filter((r) => {
    if (bounds && cfg.date) {
      const t = toTime(cfg.date(r));
      if (!(t >= bounds[0] && t <= bounds[1])) return false;
    }
    if (cfg.amount && (min !== null || max !== null)) {
      const n = Number(cfg.amount(r)) || 0;
      if (min !== null && n < min) return false;
      if (max !== null && n > max) return false;
    }
    for (const f of active) {
      const chosen = state.facets[f.key];
      if (f.match ? !f.match(r, chosen) : facetValue(f.value(r)) !== chosen) return false;
    }
    return true;
  });
  const sort = (cfg.sorts || []).find((s) => s.key === state.sort);
  if (!sort) return out;
  const sign = state.dir === 'asc' ? 1 : -1;
  return out
    .map((r, i) => ({ r, i, v: sort.value(r) }))
    .sort((a, b) => {
      const av = a.v, bv = b.v;
      const aEmpty = av === null || av === undefined || av === '' || (typeof av === 'number' && Number.isNaN(av));
      const bEmpty = bv === null || bv === undefined || bv === '' || (typeof bv === 'number' && Number.isNaN(bv));
      if (aEmpty || bEmpty) return aEmpty === bEmpty ? a.i - b.i : aEmpty ? 1 : -1;
      const c = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
      return c * sign || a.i - b.i;
    })
    .map((x) => x.r);
}

export function activeFilterCount(state: DeskFilterState): number {
  return (state.range !== 'all' ? 1 : 0)
    + Object.values(state.facets).filter(Boolean).length
    + (state.min !== '' || state.max !== '' ? 1 : 0);
}

export function normalizeFilters(raw: unknown): DeskFilterState {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<DeskFilterState>;
  const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');
  const facets: Record<string, string> = {};
  if (s.facets && typeof s.facets === 'object') {
    for (const [k, v] of Object.entries(s.facets).slice(0, 20)) if (str(v)) facets[k.slice(0, 40)] = str(v);
  }
  return {
    range: DATE_RANGES.some((r) => r.value === s.range) ? String(s.range) : 'all',
    from: str(s.from), to: str(s.to), facets, min: str(s.min), max: str(s.max),
    sort: str(s.sort), dir: s.dir === 'asc' ? 'asc' : 'desc',
  };
}

export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Stop spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function rowsToCsv<T>(rows: T[], columns: Array<{ label: string; value: (r: T) => unknown }>): string {
  return [columns.map((c) => csvCell(c.label)).join(','), ...rows.map((r) => columns.map((c) => csvCell(c.value(r))).join(','))].join('\r\n');
}

export function relativeTime(v: unknown, now = Date.now()): string {
  const t = toTime(v);
  if (Number.isNaN(t)) return '—';
  const diff = t - now;
  const abs = Math.abs(diff);
  const unit = abs < 3_600_000 ? [Math.max(1, Math.round(abs / 60_000)), 'm']
    : abs < DAY ? [Math.round(abs / 3_600_000), 'h']
    : [Math.round(abs / DAY), 'd'];
  return diff < 0 ? `${unit[0]}${unit[1]} ago` : `in ${unit[0]}${unit[1]}`;
}
