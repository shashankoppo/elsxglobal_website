/** Date ranges shared by admin reports, dashboards, and log explorers. */

export const REPORT_RANGES = [
  { key: '24h', label: 'Last 24 hours' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: 'mtd', label: 'This month' },
  { key: 'lm', label: 'Last month' },
  { key: 'qtd', label: 'This quarter' },
  { key: 'ytd', label: 'This year' },
  { key: '12m', label: 'Last 12 months' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom range' },
] as const;

export type ReportRangeKey = (typeof REPORT_RANGES)[number]['key'];
export type Grain = 'hour' | 'day' | 'week' | 'month';
export const GRAINS: Grain[] = ['hour', 'day', 'week', 'month'];

const DAY = 86_400_000;
const IST = 330 * 60_000;

/** Midnight in India time for the given instant. */
function istMidnight(t: number) {
  return Math.floor((t + IST) / DAY) * DAY - IST;
}
function istMonthStart(t: number, offset = 0) {
  const d = new Date(t + IST);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1) - IST;
}

export function parseDay(v: unknown): number | null {
  const s = String(v || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00+05:30`);
  return Number.isNaN(t) ? null : t;
}

export type ResolvedRange = { key: ReportRangeKey; from: number | null; to: number; prevFrom: number | null; prevTo: number | null };

export function resolveRange(input: { range?: unknown; from?: unknown; to?: unknown }, now = Date.now()): ResolvedRange {
  let key = (REPORT_RANGES.find((r) => r.key === input.range)?.key || '30d') as ReportRangeKey;
  const today = istMidnight(now);
  const end = today + DAY;
  let from: number | null = null;
  let to = end;
  const month = new Date(now + IST).getUTCMonth();
  switch (key) {
    case '24h': from = Math.floor(now / 3_600_000) * 3_600_000 - 23 * 3_600_000; to = Math.floor(now / 3_600_000) * 3_600_000 + 3_600_000; break;
    case '7d': from = today - 6 * DAY; break;
    case '30d': from = today - 29 * DAY; break;
    case '90d': from = today - 89 * DAY; break;
    case 'mtd': from = istMonthStart(now); break;
    case 'lm': from = istMonthStart(now, -1); to = istMonthStart(now); break;
    case 'qtd': from = istMonthStart(now, -(month % 3)); break;
    case 'ytd': from = istMonthStart(now, -month); break;
    case '12m': from = istMonthStart(now, -11); break;
    case 'all': from = null; break;
    case 'custom': {
      const a = parseDay(input.from);
      const b = parseDay(input.to);
      if (a == null && b == null) { key = '30d'; from = today - 29 * DAY; break; }
      from = a;
      to = b == null ? end : b + DAY;
      if (from != null && from >= to) [from, to] = [to - DAY, from + DAY];
      break;
    }
  }
  if (from == null) return { key, from, to, prevFrom: null, prevTo: null };
  const span = to - from;
  return { key, from, to, prevFrom: from - span, prevTo: from };
}

export function autoGrain(from: number, to: number): Grain {
  const days = (to - from) / DAY;
  if (days <= 2) return 'hour';
  if (days <= 62) return 'day';
  if (days <= 400) return 'week';
  return 'month';
}

/** Keep the chosen grain only when it produces a readable number of points. */
export function pickGrain(requested: unknown, from: number, to: number): Grain {
  const g = GRAINS.find((x) => x === requested);
  if (!g) return autoGrain(from, to);
  const days = (to - from) / DAY;
  const points = g === 'hour' ? days * 24 : g === 'day' ? days : g === 'week' ? days / 7 : days / 30;
  return points > 400 ? autoGrain(from, to) : g;
}

export function changePct(current: number, previous: number | null | undefined): number | null {
  if (previous == null) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
