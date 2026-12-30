import { rowsUnlockEnterprise } from '@/lib/portal/enterprise';

type QueryClient = {
  from: (table: string) => any; /* PostgREST builder — TODO: generate types */
};

export async function loadEnterpriseAccess(supabase: QueryClient, userId: string): Promise<boolean> {
  const [services, orders] = await Promise.all([
    supabase.from('hosting_services').select('plan_id, tier, status').eq('user_id', userId).limit(100),
    supabase.from('hosting_orders').select('plan_id, plan_tier, status').eq('user_id', userId).limit(100),
  ]);
  return rowsUnlockEnterprise([
    ...((services.data || []) as Array<{ plan_id?: string; tier?: string; status?: string }>),
    ...((orders.data || []) as Array<{ plan_id?: string; plan_tier?: string; status?: string }>),
  ]);
}
