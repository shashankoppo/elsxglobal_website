/**
 * Access-rate policies. Master writes rows; checkout/payment/API/seat paths read them.
 * Defaults match the previous hardcoded process-local limits.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export type AccessRateScope = 'global' | 'role' | 'user' | 'plan';

export type AccessRatePolicy = {
  id?: string;
  scope: AccessRateScope;
  scope_key: string;
  checkout_rpm: number | null;
  payment_rpm: number | null;
  api_rpm: number | null;
  seat_limit: number | null;
  usage_cap_paise: number | null;
  notes?: string | null;
};

export type EffectiveAccessRates = {
  checkoutRpm: number;
  paymentRpm: number;
  apiRpm: number;
  seatLimit: number;
  usageCapPaise: number | null;
};

export const DEFAULT_ACCESS_RATES: EffectiveAccessRates = {
  checkoutRpm: 8,
  paymentRpm: 20,
  apiRpm: 60,
  seatLimit: 25,
  usageCapPaise: null,
};

type RateClient = Pick<SupabaseClient, 'from'>;

function num(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

export function mergeAccessRates(
  rows: AccessRatePolicy[],
  keys: { userId?: string | null; role?: string | null; planId?: string | null }
): EffectiveAccessRates {
  const order: Array<{ scope: AccessRateScope; key: string }> = [
    { scope: 'global', key: '*' },
    ...(keys.planId ? [{ scope: 'plan' as const, key: keys.planId }] : []),
    ...(keys.role ? [{ scope: 'role' as const, key: keys.role }] : []),
    ...(keys.userId ? [{ scope: 'user' as const, key: keys.userId }] : []),
  ];
  const next = { ...DEFAULT_ACCESS_RATES };
  for (const want of order) {
    const row = rows.find((item) => item.scope === want.scope && item.scope_key === want.key);
    if (!row) continue;
    if (row.checkout_rpm != null) next.checkoutRpm = row.checkout_rpm;
    if (row.payment_rpm != null) next.paymentRpm = row.payment_rpm;
    if (row.api_rpm != null) next.apiRpm = row.api_rpm;
    if (row.seat_limit != null) next.seatLimit = row.seat_limit;
    if (row.usage_cap_paise != null) next.usageCapPaise = row.usage_cap_paise;
  }
  return next;
}

export async function loadEffectiveAccessRatesFromPg(
  keys: { userId?: string | null; role?: string | null; planId?: string | null } = {}
): Promise<EffectiveAccessRates> {
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    const rows = await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT scope, scope_key, checkout_rpm, payment_rpm, api_rpm, seat_limit, usage_cap_paise
         FROM public.access_rate_policies`
      );
      return (res.rows || []) as AccessRatePolicy[];
    });
    return mergeAccessRates(rows || [], keys);
  } catch {
    return { ...DEFAULT_ACCESS_RATES };
  }
}

export async function listAccessRatePolicies(admin: RateClient): Promise<AccessRatePolicy[]> {
  try {
    const { data } = await admin
      .from('access_rate_policies')
      .select('id, scope, scope_key, checkout_rpm, payment_rpm, api_rpm, seat_limit, usage_cap_paise, notes')
      .order('scope', { ascending: true });
    return ((data || []) as AccessRatePolicy[]).map((row) => ({
      ...row,
      checkout_rpm: num(row.checkout_rpm),
      payment_rpm: num(row.payment_rpm),
      api_rpm: num(row.api_rpm),
      seat_limit: num(row.seat_limit),
      usage_cap_paise: num(row.usage_cap_paise),
    }));
  } catch {
    return [];
  }
}

export async function loadEffectiveAccessRates(
  admin: RateClient,
  keys: { userId?: string | null; role?: string | null; planId?: string | null } = {}
): Promise<EffectiveAccessRates> {
  const rows = await listAccessRatePolicies(admin);
  return mergeAccessRates(rows, keys);
}

export async function saveAccessRatePolicy(
  admin: RateClient,
  input: Partial<AccessRatePolicy> & { scope: AccessRateScope; scope_key: string; updatedBy?: string | null }
): Promise<AccessRatePolicy> {
  const row = {
    scope: input.scope,
    scope_key: String(input.scope_key || '').trim() || (input.scope === 'global' ? '*' : ''),
    checkout_rpm: num(input.checkout_rpm),
    payment_rpm: num(input.payment_rpm),
    api_rpm: num(input.api_rpm),
    seat_limit: num(input.seat_limit),
    usage_cap_paise: num(input.usage_cap_paise),
    notes: input.notes || null,
    updated_by: input.updatedBy || null,
    updated_at: new Date().toISOString(),
  };
  if (!row.scope_key) throw new Error('scope_key is required');
  const { data, error } = await admin
    .from('access_rate_policies')
    .upsert(row, { onConflict: 'scope,scope_key' })
    .select('id, scope, scope_key, checkout_rpm, payment_rpm, api_rpm, seat_limit, usage_cap_paise, notes')
    .maybeSingle();
  if (error || !data) throw new Error(error?.message || 'Access rate could not be saved');
  return data as AccessRatePolicy;
}

export async function deleteAccessRatePolicy(admin: RateClient, id: string): Promise<void> {
  if (!id) throw new Error('id is required');
  const { error } = await admin.from('access_rate_policies').delete().eq('id', id);
  if (error) throw new Error('Access rate could not be deleted');
}

export async function monthUsagePaise(userId: string, admin?: RateClient): Promise<number> {
  if (!userId) return 0;
  if (admin) {
    try {
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(0, 0, 0, 0);
      const { data } = await admin
        .from('usage_records')
        .select('amount_paise')
        .eq('user_id', userId)
        .gte('created_at', monthStart.toISOString());
      return (data || []).reduce((sum, row) => sum + Math.max(0, Math.round(Number(row.amount_paise || 0))), 0);
    } catch {
      return 0;
    }
  }
  try {
    const { withPgClient } = await import('@/lib/db/pgFallback');
    return await withPgClient(async (client) => {
      const res = await client.query(
        `SELECT COALESCE(SUM(amount_paise), 0)::bigint AS total
         FROM public.usage_records
         WHERE user_id = $1
           AND created_at >= date_trunc('month', now())`,
        [userId]
      );
      return Number(res.rows?.[0]?.total || 0);
    });
  } catch {
    return 0;
  }
}

export async function assertWithinUsageCap(
  userId: string,
  extraPaise = 0,
  keys: { role?: string | null; planId?: string | null } = {},
  admin?: RateClient
): Promise<{ ok: true } | { ok: false; error: string }> {
  const rates = admin
    ? await loadEffectiveAccessRates(admin, { userId, role: keys.role, planId: keys.planId })
    : await loadEffectiveAccessRatesFromPg({ userId, role: keys.role, planId: keys.planId });
  if (rates.usageCapPaise == null) return { ok: true };
  const used = await monthUsagePaise(userId, admin);
  if (used + Math.max(0, extraPaise) > rates.usageCapPaise) {
    return { ok: false, error: 'This account has reached its metered usage cap for the month.' };
  }
  return { ok: true };
}
