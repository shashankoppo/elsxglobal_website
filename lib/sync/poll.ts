/** Shared live-sync polling. Empty desks back off, then stop hitting Postgres. */

export const SYNC_POLL_MIN_MS = 4_000;
export const SYNC_POLL_MAX_MS = 20_000;
export const SYNC_EMPTY_STOP = 6;
export const SYNC_IDLE_PING_MS = 20_000;

export function nextPollDelayMs(emptyStreak: number): number | null {
  if (emptyStreak >= SYNC_EMPTY_STOP) return null;
  const factor = Math.max(0, emptyStreak);
  return Math.min(SYNC_POLL_MAX_MS, SYNC_POLL_MIN_MS * 2 ** factor);
}

export function isPrefetchSelf(api: string): boolean {
  return api.split('?')[0] === '/api/sync/prefetch';
}

export function withoutPrefetchSelf(apis: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const api of apis) {
    if (!api || isPrefetchSelf(api) || seen.has(api)) continue;
    seen.add(api);
    out.push(api);
  }
  return out;
}
