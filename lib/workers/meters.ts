/** Count stored /w/ invocation logs. Empty stays empty. Query failures stay null. */

import type { SupabaseClient } from '@supabase/supabase-js';

export type WorkerMeter = {
  requests24h: number | null;
  latencyMs: number | null;
  errorRate: number | null;
};

const SAMPLE_LIMIT = 5000;

function emptyMeter(): WorkerMeter {
  return { requests24h: null, latencyMs: null, errorRate: null };
}

function roundLatency(total: number, count: number): number | null {
  return count ? Math.round((total / count) * 100) / 100 : null;
}

function roundErrorRate(errors: number, count: number): number | null {
  return count ? Math.round((errors / count) * 1000) / 1000 : null;
}

async function countWorkerLogs(
  supabase: SupabaseClient,
  workerId: string,
  since: string,
): Promise<number | null> {
  const { count, error } = await supabase
    .from('cloud_worker_logs')
    .select('id', { count: 'exact', head: true })
    .eq('worker_id', workerId)
    .gte('timestamp', since);
  if (error) return null;
  return typeof count === 'number' ? count : 0;
}

export async function loadWorkerMeters(
  supabase: SupabaseClient,
  workerIds: string[],
): Promise<{ byId: Map<string, WorkerMeter>; totals: WorkerMeter }> {
  const byId = new Map<string, WorkerMeter>();
  if (workerIds.length === 0) return { byId, totals: emptyMeter() };
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const counts = await Promise.all(workerIds.map((id) => countWorkerLogs(supabase, id, since)));
  if (counts.some((value) => value == null)) {
    return { byId, totals: emptyMeter() };
  }

  const { data, error } = await supabase
    .from('cloud_worker_logs')
    .select('worker_id, status_code, duration_ms, timestamp')
    .in('worker_id', workerIds)
    .gte('timestamp', since)
    .limit(SAMPLE_LIMIT);
  if (error) return { byId, totals: emptyMeter() };

  const buckets = new Map<string, { latency: number; errors: number; sampled: number }>();
  for (const row of data || []) {
    const id = String(row.worker_id || '');
    const current = buckets.get(id) || { latency: 0, errors: 0, sampled: 0 };
    current.sampled += 1;
    current.latency += Number(row.duration_ms) || 0;
    if (Number(row.status_code) >= 400) current.errors += 1;
    buckets.set(id, current);
  }

  let totalCount = 0;
  let totalLatency = 0;
  let totalErrors = 0;
  let sampled = 0;
  workerIds.forEach((id, index) => {
    const requests24h = counts[index] as number;
    const bucket = buckets.get(id);
    byId.set(id, {
      requests24h,
      latencyMs: bucket ? roundLatency(bucket.latency, bucket.sampled) : null,
      errorRate: bucket ? roundErrorRate(bucket.errors, bucket.sampled) : null,
    });
    totalCount += requests24h;
    if (bucket) {
      totalLatency += bucket.latency;
      totalErrors += bucket.errors;
      sampled += bucket.sampled;
    }
  });

  return {
    byId,
    totals: {
      requests24h: totalCount,
      latencyMs: roundLatency(totalLatency, sampled),
      errorRate: roundErrorRate(totalErrors, sampled),
    },
  };
}
