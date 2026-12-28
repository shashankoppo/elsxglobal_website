/**
 * A-03 meter collectors — storage / tunnel hourly ticks from live cloud tables.
 * Boot-safe / cron-callable. Never invents fake fleet usage.
 */

import {
  recordStorageGbHours,
  recordTunnelHours,
  type MeterSupabase,
  type UsageMeterResult,
} from '@/lib/orchestration/usageMeter';
import { resolveMeterUnitPricePaise } from '@/lib/orchestration/meterRates';

type SimpleRow = {
  id?: string;
  user_id?: string;
  tenant_id?: string;
  status?: string;
  size_bytes?: number | string | null;
  size_gb?: number | string | null;
  storage_gb?: number | string | null;
  quota_gb?: number | string | null;
};

type ListClient = {
  from: (table: string) => {
    select: (cols: string) => PromiseLike<{ data: SimpleRow[] | null; error: { message: string } | null }> & {
      eq: (
        col: string,
        val: string
      ) => PromiseLike<{ data: SimpleRow[] | null; error: { message: string } | null }>;
      gte: (
        col: string,
        val: string
      ) => {
        eq: (
          col: string,
          val: string
        ) => PromiseLike<{ data: Array<{ id?: string }> | null; error: { message: string } | null }>;
      };
    };
  };
};

const BILLABLE = new Set(['active', 'running', 'online', 'provisioning']);

function ownerId(row: SimpleRow): string {
  return String(row.tenant_id || row.user_id || '').trim();
}

function isBillable(row: SimpleRow): boolean {
  const status = String(row.status || 'active').toLowerCase();
  return BILLABLE.has(status);
}

async function listResources(supabase: ListClient, table: string): Promise<SimpleRow[]> {
  const selects = [
    'id, user_id, tenant_id, status, size_bytes, size_gb, storage_gb, quota_gb',
    'id, user_id, tenant_id, status, size_bytes',
    'id, tenant_id, status, size_bytes',
    '*',
  ];
  for (const cols of selects) {
    try {
      const listed = await supabase.from(table).select(cols);
      if (!listed.error) return (listed.data || []).filter(isBillable);
    } catch {
      /* try the next column set */
    }
  }
  console.warn(`[meterCollectors] ${table} list failed`);
  return [];
}

function gbFromRow(row: SimpleRow): number {
  const bytes = Number(row.size_bytes);
  if (Number.isFinite(bytes) && bytes > 0) return bytes / 1_000_000_000;
  const raw = row.size_gb ?? row.storage_gb ?? row.quota_gb;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

function hourStartIso(now = new Date()): string {
  const start = new Date(now);
  start.setUTCMinutes(0, 0, 0);
  return start.toISOString();
}

async function alreadyTicked(
  supabase: ListClient,
  serviceId: string,
  productType: string,
  hourStart: string,
): Promise<boolean> {
  try {
    const listed = await supabase
      .from('usage_records')
      .select('id, product_type')
      .gte('billing_period_start', hourStart)
      .eq('service_id', serviceId);
    if (listed.error) return false;
    const rows = (listed.data || []) as Array<{ id?: string; product_type?: string }>;
    return rows.some((row) => String(row.product_type || '') === productType);
  } catch {
    return false;
  }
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
  const hourStart = hourStartIso();

  const storagePrice = resolveMeterUnitPricePaise('storage');
  const tunnelPrice = resolveMeterUnitPricePaise('tunnels');

  const objectRows = await listResources(supabase, 'cloud_storage_buckets');
  for (const row of objectRows) {
    const userId = ownerId(row);
    const gbHours = gbFromRow(row);
    if (!userId || !row.id || gbHours <= 0) continue;
    if (await alreadyTicked(supabase, String(row.id), 'storage', hourStart)) continue;
    const res = await recordStorageGbHours(supabase, {
      userId,
      gbHours,
      serviceId: String(row.id),
      unitPricePaise: storagePrice,
    });
    results.push(res);
    if (res.success && !res.skipped) storageTicks += 1;
    if (!res.success) failed += 1;
  }

  // Workers and containers stay inventory-only on the default stack.
  // Do not invent request or pod-hour ticks while the usage catalog marks them unmetered.

  const tunnels = await listResources(supabase, 'cloud_tunnels');
  for (const row of tunnels) {
    const userId = ownerId(row);
    if (!userId || !row.id) continue;
    if (await alreadyTicked(supabase, String(row.id), 'tunnels', hourStart)) continue;
    const res = await recordTunnelHours(supabase, {
      userId,
      hours: 1,
      serviceId: String(row.id),
      unitPricePaise: tunnelPrice,
    });
    results.push(res);
    if (res.success && !res.skipped) tunnelTicks += 1;
    if (!res.success) failed += 1;
  }

  return { storageTicks, tunnelTicks, failed, results };
}
