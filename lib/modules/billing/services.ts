/**
 * Billing façade — service DTOs for reseller subtree (reseller module must not query hosting_services).
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export interface ServiceDto {
  id: string;
  user_id: string;
  order_id: string | null;
  plan_name: string | null;
  status: string;
  hostname: string | null;
  domain: string | null;
  location: string | null;
  reseller_id: string | null;
  renewal_date: string | null;
  created_at: string;
}

export async function listServicesForReseller(
  admin: SupabaseClient,
  resellerId: string,
  limit = 50
): Promise<ServiceDto[]> {
  const { data } = await admin
    .from('hosting_services')
    .select(
      'id, user_id, order_id, plan_name, status, hostname, domain, location, reseller_id, renewal_date, created_at'
    )
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (data?.length) return data as ServiceDto[];

  // Fallback via linked customers for pre-stamp rows
  const { data: links } = await admin
    .from('reseller_customers')
    .select('customer_user_id')
    .eq('reseller_id', resellerId);
  const ids = (links || []).map((l) => l.customer_user_id).filter(Boolean);
  if (!ids.length) return [];

  const { data: legacy } = await admin
    .from('hosting_services')
    .select(
      'id, user_id, order_id, plan_name, status, hostname, domain, location, reseller_id, renewal_date, created_at'
    )
    .in('user_id', ids)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (legacy || []) as ServiceDto[];
}
