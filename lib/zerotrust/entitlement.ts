import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { getPlan, type PlanCategory } from '@/lib/platform/plan-registry';
import { sql } from '@/lib/zerotrust/db';

const ELIGIBLE = new Set<PlanCategory>(['tunnels', 'waf', 'vps', 'cloud_vps', 'dedicated', 'cloud_vpn']);
const ENTITLED_ORDER = ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'];

export async function zeroTrustEntitled(user: { email?: string | null; app_metadata?: Record<string, unknown> | null }, ownerId: string): Promise<boolean> {
  if (isStaffAdminFromAppMetadata(user)) return true;
  const rows = await sql<{ plan_id: string | null }>(
    `SELECT plan_id::text AS plan_id FROM public.hosting_services
       WHERE user_id::text = $1 AND coalesce(status, '') NOT IN ('cancelled', 'terminated', 'suspended', 'expired')
     UNION ALL
     SELECT plan_id::text FROM public.hosting_orders WHERE user_id::text = $1 AND status = ANY($2::text[])`,
    [ownerId, ENTITLED_ORDER],
  );
  return rows.some((row) => {
    const category = getPlan(String(row.plan_id || ''))?.category;
    return Boolean(category && ELIGIBLE.has(category));
  });
}
