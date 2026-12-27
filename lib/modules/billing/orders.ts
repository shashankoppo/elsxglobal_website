/**
 * Billing module façade — order DTOs for other modules (reseller never queries hosting_orders).
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export interface OrderDto {
  id: string;
  user_id: string;
  plan_id?: string | null;
  plan_name: string | null;
  status: string;
  total: number;
  currency?: string | null;
  reseller_id?: string | null;
  billing_cycle?: string | null;
  domain?: string | null;
  user_email?: string | null;
  created_at: string;
}

const ORDER_SELECT =
  'id, user_id, plan_id, plan_name, status, total, currency, reseller_id, billing_cycle, domain, user_email, created_at';
const ORDER_SELECT_FALLBACK = 'id, user_id, plan_name, status, total, currency, reseller_id, created_at';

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
  const primary = await admin
    .from('hosting_orders')
    .select(ORDER_SELECT)
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false })
    .limit(limit);
  const data = primary.error
    ? (
        await admin
          .from('hosting_orders')
          .select(ORDER_SELECT_FALLBACK)
          .eq('reseller_id', resellerId)
          .order('created_at', { ascending: false })
          .limit(limit)
      ).data
    : primary.data;

  if (data?.length) return data as OrderDto[];

  // Fallback: linked customers without stamped reseller_id (pre-migration rows)
  const { data: links } = await admin
    .from('reseller_customers')
    .select('customer_user_id')
    .eq('reseller_id', resellerId);
  const ids = (links || []).map((l) => l.customer_user_id).filter(Boolean);
  if (!ids.length) return [];

  const legacyPrimary = await admin
    .from('hosting_orders')
    .select(ORDER_SELECT)
    .in('user_id', ids)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (legacyPrimary.error) {
    const { data: legacy } = await admin
      .from('hosting_orders')
      .select(ORDER_SELECT_FALLBACK)
      .in('user_id', ids)
      .order('created_at', { ascending: false })
      .limit(limit);
    return (legacy || []) as OrderDto[];
  }
  return (legacyPrimary.data || []) as OrderDto[];
}

export async function getOrderDto(
  admin: SupabaseClient,
  orderId: string
): Promise<OrderDto | null> {
  const primary = await admin.from('hosting_orders').select(ORDER_SELECT).eq('id', orderId).maybeSingle();
  if (!primary.error) return (primary.data as OrderDto | null) ?? null;
  const { data } = await admin.from('hosting_orders').select(ORDER_SELECT_FALLBACK).eq('id', orderId).maybeSingle();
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
