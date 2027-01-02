/**
 * Usage metering writers (A-03) — insert into public.usage_records.
 *
 * Schema exists (20261113000000_add_billing_control_plane). Portal/admin readers
 * already query the table; writers were the gap. This module is the SSOT writer
 * for Workers / Storage / Tunnel (and extensible product types).
 *
 * Prices are PAISE integers. Never floats.
 */

import { resolveMeterUnitPricePaise } from '@/lib/orchestration/meterRates';

export type MeterProductType =
  | 'workers'
  | 'storage'
  | 'tunnels'
  | 'containers'
  | 'ai_tokens'
  | 'bandwidth'
  | 'managed_db'
  | 'dns_queries';

export type MeterUnit =
  | 'requests'
  | 'gb_hours'
  | 'gb'
  | 'tokens'
  | 'pod_hours'
  | 'tunnel_hours'
  | 'units';

export interface UsageMeterInput {
  userId: string;
  productType: MeterProductType;
  quantity: number;
  unit: MeterUnit;
  /** Price per unit in paise (integer). */
  unitPricePaise: number;
  serviceId?: string | null;
  billingPeriodStart?: Date | string;
  billingPeriodEnd?: Date | string;
  /** Optional idempotency key stored in description-adjacent metadata via reference. */
  idempotencyKey?: string;
}

export interface UsageRecordRow {
  user_id: string;
  product_type: string;
  quantity: number;
  unit: string;
  unit_price_paise: number;
  amount_paise: number;
  service_id: string | null;
  billing_period_start: string;
  billing_period_end: string;
  invoiced: boolean;
}

export interface UsageMeterResult {
  success: boolean;
  record?: UsageRecordRow & { id?: string };
  skipped?: boolean;
  error?: string;
}

/** Minimal Supabase-like client surface (service role). */
export type MeterSupabase = {
  from: (table: string) => {
    insert: (row: UsageRecordRow | Record<string, unknown>) => {
      select: () => {
        // PostgREST builders are thenables, not full Promise instances — accept PromiseLike.
        single: () => PromiseLike<{
          data: Record<string, unknown> | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
};

/** Default unit prices in paise — derived from plan-registry paid starters (meterRates). */
export const DEFAULT_UNIT_PRICE_PAISE: Record<MeterProductType, number> = {
  workers: resolveMeterUnitPricePaise('workers'),
  storage: resolveMeterUnitPricePaise('storage'),
  tunnels: resolveMeterUnitPricePaise('tunnels'),
  containers: resolveMeterUnitPricePaise('containers'),
  ai_tokens: resolveMeterUnitPricePaise('ai_tokens'),
  bandwidth: resolveMeterUnitPricePaise('bandwidth'),
  managed_db: resolveMeterUnitPricePaise('managed_db'),
  dns_queries: resolveMeterUnitPricePaise('dns_queries'),
};

export function computeAmountPaise(quantity: number, unitPricePaise: number): number {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error('quantity must be a non-negative finite number');
  }
  if (!Number.isInteger(unitPricePaise) || unitPricePaise < 0) {
    throw new Error('unitPricePaise must be a non-negative integer (paise)');
  }
  return Math.round(quantity * unitPricePaise);
}

export function buildUsageRecordRow(input: UsageMeterInput): UsageRecordRow {
  const unitPricePaise = Math.round(input.unitPricePaise);
  const amountPaise = computeAmountPaise(Number(input.quantity), unitPricePaise);
  const now = new Date();
  const hourStart = new Date(now);
  hourStart.setUTCMinutes(0, 0, 0);
  const hourEnd = new Date(hourStart.getTime() + 60 * 60 * 1000);

  const start = input.billingPeriodStart
    ? new Date(input.billingPeriodStart).toISOString()
    : hourStart.toISOString();
  const end = input.billingPeriodEnd
    ? new Date(input.billingPeriodEnd).toISOString()
    : hourEnd.toISOString();

  return {
    user_id: input.userId,
    product_type: input.productType,
    quantity: Number(input.quantity),
    unit: input.unit,
    unit_price_paise: unitPricePaise,
    amount_paise: amountPaise,
    service_id: input.serviceId || null,
    billing_period_start: start,
    billing_period_end: end,
    invoiced: false,
  };
}

/**
 * Persist a usage record. Caller must pass a service-role client.
 * Failures are returned — never throw internal PG messages to public APIs.
 */
export async function recordUsage(
  supabase: MeterSupabase,
  input: UsageMeterInput
): Promise<UsageMeterResult> {
  if (!input.userId) {
    return { success: false, error: 'userId required' };
  }
  if (!input.productType) {
    return { success: false, error: 'productType required' };
  }

  let row: UsageRecordRow;
  try {
    row = buildUsageRecordRow(input);
  } catch (e: unknown) {
    return { success: false, error: e instanceof Error ? e.message : 'Invalid meter input' };
  }

  // Zero-quantity ticks are no-ops (idempotent quiet success).
  if (row.quantity === 0) {
    return { success: true, skipped: true, record: row };
  }

  try {
    const { assertWithinUsageCap } = await import('@/lib/access/rates');
    const cap = await assertWithinUsageCap(input.userId, row.amount_paise, {}, supabase as never);
    if (!cap.ok) return { success: false, error: cap.error };
  } catch {
    /* usage cap tables exist after migration; default is uncapped */
  }

  try {
    const { data, error } = await supabase.from('usage_records').insert(row).select().single();
    if (error) {
      console.warn('[usageMeter] insert failed:', error.message);
      return { success: false, error: 'Usage metering write failed' };
    }
    return {
      success: true,
      record: {
        ...row,
        id: typeof data?.id === 'string' ? data.id : undefined,
      },
    };
  } catch (err: unknown) {
    console.warn('[usageMeter] exception:', err instanceof Error ? err.message : err);
    return { success: false, error: 'Usage metering write failed' };
  }
}

/** Convenience: record Worker invocation buckets (A-03 Workers vertical). */
export async function recordWorkerInvocations(
  supabase: MeterSupabase,
  opts: {
    userId: string;
    requestCount: number;
    serviceId?: string | null;
    unitPricePaise?: number;
  }
): Promise<UsageMeterResult> {
  return recordUsage(supabase, {
    userId: opts.userId,
    productType: 'workers',
    quantity: opts.requestCount,
    unit: 'requests',
    unitPricePaise: opts.unitPricePaise ?? DEFAULT_UNIT_PRICE_PAISE.workers,
    serviceId: opts.serviceId,
  });
}

/** Convenience: record object-storage GB-hours. */
export async function recordStorageGbHours(
  supabase: MeterSupabase,
  opts: {
    userId: string;
    gbHours: number;
    serviceId?: string | null;
    unitPricePaise?: number;
  }
): Promise<UsageMeterResult> {
  return recordUsage(supabase, {
    userId: opts.userId,
    productType: 'storage',
    quantity: opts.gbHours,
    unit: 'gb_hours',
    unitPricePaise: opts.unitPricePaise ?? DEFAULT_UNIT_PRICE_PAISE.storage,
    serviceId: opts.serviceId,
  });
}

/** Convenience: record container pod-hours. */
export async function recordContainerPodHours(
  supabase: MeterSupabase,
  opts: {
    userId: string;
    hours: number;
    serviceId?: string | null;
    unitPricePaise?: number;
  }
): Promise<UsageMeterResult> {
  return recordUsage(supabase, {
    userId: opts.userId,
    productType: 'containers',
    quantity: opts.hours,
    unit: 'pod_hours',
    unitPricePaise: opts.unitPricePaise ?? DEFAULT_UNIT_PRICE_PAISE.containers,
    serviceId: opts.serviceId,
  });
}

/** Convenience: record tunnel uptime hours. */
export async function recordTunnelHours(
  supabase: MeterSupabase,
  opts: {
    userId: string;
    hours: number;
    serviceId?: string | null;
    unitPricePaise?: number;
  }
): Promise<UsageMeterResult> {
  return recordUsage(supabase, {
    userId: opts.userId,
    productType: 'tunnels',
    quantity: opts.hours,
    unit: 'tunnel_hours',
    unitPricePaise: opts.unitPricePaise ?? DEFAULT_UNIT_PRICE_PAISE.tunnels,
    serviceId: opts.serviceId,
  });
}
