/**
 * Billing module façade — order DTOs for other modules (reseller never queries hosting_orders).
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export interface OrderDto {
  id: string;
  user_id: string;
  plan_name: string | null;
  status: string;
  total: number;
  currency?: string | null;
  reseller_id?: string | null;
  created_at: string;
}

/** Total in paise when stored as rupees float — normalize carefully. */
export function orderTotalToPaise(total: number | null | undefined): number {
  const n = Number(total || 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  // Historical rows may be INR major units; if value looks like paise (>= 10000 and integer-ish for small plans) keep as-is when already large.
  // Convention in this codebase: hosting_orders.total is often rupees. Convert to paise.
  return Math.round(n * 100);
}

export async function listOrdersForReseller(
  admin: SupabaseClient,
  resellerId: string,
  limit = 50
): Promise<OrderDto[]> {
  const { data } = await admin
    .from('hosting_orders')
    .select('id, user_id, plan_name, status, total, currency, reseller_id, created_at')
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (data?.length) return data as OrderDto[];

  // Fallback: linked customers without stamped reseller_id (pre-migration rows)
  const { data: links } = await admin
    .from('reseller_customers')
    .select('customer_user_id')
    .eq('reseller_id', resellerId);
  const ids = (links || []).map((l) => l.customer_user_id).filter(Boolean);
  if (!ids.length) return [];

  const { data: legacy } = await admin
    .from('hosting_orders')
    .select('id, user_id, plan_name, status, total, currency, reseller_id, created_at')
    .in('user_id', ids)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (legacy || []) as OrderDto[];
}

export async function getOrderDto(
  admin: SupabaseClient,
  orderId: string
): Promise<OrderDto | null> {
  const { data } = await admin
    .from('hosting_orders')
    .select('id, user_id, plan_name, status, total, currency, reseller_id, created_at')
    .eq('id', orderId)
    .maybeSingle();
  return (data as OrderDto | null) ?? null;
}

export async function stampOrderResellerId(
  admin: SupabaseClient,
  orderId: string,
  resellerId: string
): Promise<void> {
  await admin
    .from('hosting_orders')
    .update({ reseller_id: resellerId, updated_at: new Date().toISOString() })
    .eq('id', orderId)
    .is('reseller_id', null);
}
