/**
 * A-03 meter collectors — storage / tunnel hourly ticks from live cloud tables.
 * Boot-safe / cron-callable. Never invents fake fleet usage.
 */

import {
  recordStorageGbHours,
  recordTunnelHours,
  recordWorkerInvocations,
  recordContainerPodHours,
  type MeterSupabase,
  type UsageMeterResult,
} from '@/lib/orchestration/usageMeter';
import { resolveMeterUnitPricePaise } from '@/lib/orchestration/meterRates';

type SimpleRow = {
  id?: string;
  user_id?: string;
  status?: string;
  size_gb?: number | string | null;
  storage_gb?: number | string | null;
  quota_gb?: number | string | null;
};

type ListClient = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (
        col: string,
        val: string
      ) => PromiseLike<{ data: SimpleRow[] | null; error: { message: string } | null }>;
    } & PromiseLike<{ data: SimpleRow[] | null; error: { message: string } | null }>;
  };
};

async function listActive(supabase: ListClient, table: string): Promise<SimpleRow[]> {
  try {
    const { data, error } = await supabase
      .from(table)
      .select('id, user_id, status, size_gb, storage_gb, quota_gb')
      .eq('status', 'active');
    if (!error) return data || [];

    const fallback = await supabase
      .from(table)
      .select('id, user_id, status, size_gb, storage_gb, quota_gb');
    if (fallback.error) {
      console.warn(`[meterCollectors] ${table} list failed:`, error.message);
      return [];
    }
    return (fallback.data || []).filter((r) => {
      const s = String(r.status || 'active').toLowerCase();
      return s === 'active' || s === 'running' || s === 'online';
    });
  } catch (e) {
    console.warn(`[meterCollectors] ${table} exception:`, e instanceof Error ? e.message : e);
    return [];
  }
}

function gbFromRow(row: SimpleRow): number {
  const raw = row.size_gb ?? row.storage_gb ?? row.quota_gb ?? 1;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return n;
}

export interface CollectorRunResult {
  storageTicks: number;
  tunnelTicks: number;
  failed: number;
  results: UsageMeterResult[];
}

/**
 * Tick one hour of storage GB-hours and tunnel-hours for active resources.
 * Intended for cron every hour (or boot-safe admin/secret trigger).
 */
export async function runHourlyMeterCollectors(
  supabase: MeterSupabase & ListClient
): Promise<CollectorRunResult> {
  const results: UsageMeterResult[] = [];
  let storageTicks = 0;
  let tunnelTicks = 0;
  let failed = 0;

  const storagePrice = resolveMeterUnitPricePaise('storage');
  const tunnelPrice = resolveMeterUnitPricePaise('tunnels');
  const workerPrice = resolveMeterUnitPricePaise('workers');
  const containerPrice = resolveMeterUnitPricePaise('containers');

  const objectRows = await listActive(supabase, 'cloud_storage_buckets');
  for (const row of objectRows) {
    if (!row.user_id) continue;
    const res = await recordStorageGbHours(supabase, {
      userId: String(row.user_id),
      gbHours: gbFromRow(row),
      serviceId: row.id ? String(row.id) : null,
      unitPricePaise: storagePrice,
    });
    results.push(res);
    if (res.success && !res.skipped) storageTicks += 1;
    if (!res.success) failed += 1;
  }

  const workers = await listActive(supabase, 'cloud_workers');
  for (const row of workers) {
    if (!row.user_id) continue;
    const res = await recordWorkerInvocations(supabase, {
      userId: String(row.user_id),
      requestCount: 1,
      serviceId: row.id ? String(row.id) : null,
      unitPricePaise: workerPrice,
    });
    results.push(res);
    if (!res.success) failed += 1;
  }

  const containers = await listActive(supabase, 'cloud_containers');
  for (const row of containers) {
    if (!row.user_id) continue;
    const res = await recordContainerPodHours(supabase, {
      userId: String(row.user_id),
      hours: 1,
      serviceId: row.id ? String(row.id) : null,
      unitPricePaise: containerPrice,
    });
    results.push(res);
    if (!res.success) failed += 1;
  }

  const tunnels = await listActive(supabase, 'cloud_tunnels');
  for (const row of tunnels) {
    if (!row.user_id) continue;
    const res = await recordTunnelHours(supabase, {
      userId: String(row.user_id),
      hours: 1,
      serviceId: row.id ? String(row.id) : null,
      unitPricePaise: tunnelPrice,
    });
    results.push(res);
    if (res.success && !res.skipped) tunnelTicks += 1;
    if (!res.success) failed += 1;
  }

  return { storageTicks, tunnelTicks, failed, results };
}
