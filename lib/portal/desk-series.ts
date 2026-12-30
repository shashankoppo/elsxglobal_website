/**
 * Bucket real timestamps into a day series. Empty input stays empty.
 * Days with no rows are omitted so the chart never invents a baseline.
 */

export type DeskSeriesPoint = { t: string; value: number; part?: number };

function utcDay(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function bucketCountsByDay(
  rows: Array<{ created_at?: string | null }>,
  opts?: { failed?: (row: { created_at?: string | null } & Record<string, unknown>) => boolean },
): DeskSeriesPoint[] {
  const counts = new Map<string, { value: number; part: number }>();
  for (const row of rows) {
    const day = row.created_at ? utcDay(String(row.created_at)) : null;
    if (!day) continue;
    const current = counts.get(day) || { value: 0, part: 0 };
    current.value += 1;
    if (opts?.failed?.(row as { created_at?: string | null } & Record<string, unknown>)) current.part += 1;
    counts.set(day, current);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([t, item]) => (item.part ? { t, value: item.value, part: item.part } : { t, value: item.value }));
}

export function bucketSumsByDay(
  rows: Array<{ created_at?: string | null; quantity?: number | null }>,
): DeskSeriesPoint[] {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const day = row.created_at ? utcDay(String(row.created_at)) : null;
    if (!day) continue;
    const quantity = Number(row.quantity);
    sums.set(day, (sums.get(day) || 0) + (Number.isFinite(quantity) ? quantity : 0));
  }
  return [...sums.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([t, value]) => ({ t, value }));
}
