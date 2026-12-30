import { getPlan } from '@/lib/platform/plan-registry';

export const ENTERPRISE_DESKS = [
  { id: 'ent-zt', href: '/portal/enterprise/zero-trust', label: 'Advanced Zero Trust', kind: 'zt' },
  { id: 'ent-rules', href: '/portal/enterprise/rules', label: 'Custom rules at scale', kind: 'rules' },
  { id: 'ent-network', href: '/portal/enterprise/networking', label: 'Dedicated networking', kind: 'network' },
  { id: 'ent-sla', href: '/portal/enterprise/sla', label: 'SLA dashboard', kind: 'sla' },
  { id: 'ent-audit', href: '/portal/enterprise/audit', label: 'Audit exports', kind: 'audit' },
  { id: 'ent-support', href: '/portal/enterprise/support', label: 'Priority support', kind: 'support' },
  { id: 'ent-config', href: '/portal/enterprise/configurations', label: 'Enterprise configurations', kind: 'config' },
] as const;

export type EnterpriseKind = (typeof ENTERPRISE_DESKS)[number]['kind'];

export function planLooksEnterprise(planId?: string | null, tier?: string | null): boolean {
  const plan = planId ? getPlan(String(planId)) : null;
  const resolved = String(plan?.tier || tier || '').toLowerCase();
  return resolved === 'enterprise';
}

export function rowsUnlockEnterprise(
  rows: Array<{ plan_id?: string | null; plan_tier?: string | null; tier?: string | null; status?: string | null }>
): boolean {
  return rows.some((row) => {
    const status = String(row.status || '').toLowerCase();
    if (status && !['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'].includes(status)) {
      return false;
    }
    return planLooksEnterprise(row.plan_id, row.plan_tier || row.tier);
  });
}
