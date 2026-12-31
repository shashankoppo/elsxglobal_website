/** Count stored /w/ invocation logs. Empty stays empty. */

import type { SupabaseClient } from '@supabase/supabase-js';

export type WorkerMeter = {
  requests24h: number | null;
  latencyMs: number | null;
  errorRate: number | null;
};

export async function loadWorkerMeters(
  supabase: SupabaseClient,
  workerIds: string[],
): Promise<{ byId: Map<string, WorkerMeter>; totals: WorkerMeter }> {
  const empty: WorkerMeter = { requests24h: null, latencyMs: null, errorRate: null };
  const byId = new Map<string, WorkerMeter>();
  if (workerIds.length === 0) return { byId, totals: empty };
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('cloud_worker_logs')
    .select('worker_id, status_code, duration_ms, timestamp')
    .in('worker_id', workerIds)
    .gte('timestamp', since)
    .limit(5000);
  if (error) return { byId, totals: empty };
  const buckets = new Map<string, { count: number; latency: number; errors: number }>();
  for (const row of data || []) {
    const id = String(row.worker_id || '');
    const current = buckets.get(id) || { count: 0, latency: 0, errors: 0 };
    current.count += 1;
    current.latency += Number(row.duration_ms) || 0;
    if (Number(row.status_code) >= 400) current.errors += 1;
    buckets.set(id, current);
  }
  let totalCount = 0;
  let totalLatency = 0;
  let totalErrors = 0;
  for (const id of workerIds) {
    const bucket = buckets.get(id);
    if (!bucket) {
      byId.set(id, { requests24h: 0, latencyMs: null, errorRate: null });
      continue;
    }
    byId.set(id, {
      requests24h: bucket.count,
      latencyMs: bucket.count ? Math.round((bucket.latency / bucket.count) * 100) / 100 : null,
      errorRate: bucket.count ? Math.round((bucket.errors / bucket.count) * 1000) / 1000 : null,
    });
    totalCount += bucket.count;
    totalLatency += bucket.latency;
    totalErrors += bucket.errors;
  }
  return {
    byId,
    totals: {
      requests24h: totalCount,
      latencyMs: totalCount ? Math.round((totalLatency / totalCount) * 100) / 100 : null,
      errorRate: totalCount ? Math.round((totalErrors / totalCount) * 1000) / 1000 : null,
    },
  };
}
