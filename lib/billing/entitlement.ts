import { NextResponse } from 'next/server';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { createServiceClient } from '@/lib/supabase/server';
import { getPlan, type PlanCategory } from '@/lib/platform/plan-registry';

const ENTITLED_ORDER = ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'];

export async function blockIfUnpaidCreate(
  user: Identity | null,
  verb: string | undefined | null,
  opts?: { category?: PlanCategory }
): Promise<NextResponse | null> {
  if (!actionNeedsPurchase(verb)) return null;
  return blockUnpaidCloudCreate(user, opts);
}

export function actionNeedsPurchase(action: string | undefined | null): boolean {
  const value = String(action || '').toLowerCase();
  return /create|deploy|provision|add_rule|add_zone/.test(value);
}

type Identity = {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
};

/**
 * Staff bypass. Everyone else needs a paid order (optionally matching plan category)
 * or an existing service row.
 */
export async function blockUnpaidCloudCreate(
  user: Identity | null,
  opts?: { category?: PlanCategory }
): Promise<NextResponse | null> {
  if (!user?.id) {
    return NextResponse.json(
      { error: 'Sign in before creating a product.', checkout: '/portal/login' },
      { status: 401 }
    );
  }
  if (isStaffAdminFromAppMetadata(user)) return null;

  try {
    const admin = createServiceClient();
    const { data: orders } = await admin
      .from('hosting_orders')
      .select('id, plan_id')
      .eq('user_id', user.id)
      .in('status', ENTITLED_ORDER)
      .limit(50);

    if (orders && orders.length > 0) {
      if (!opts?.category) {
        return NextResponse.json(
          {
            error: 'This create needs a matching paid plan category. A different product on the account does not unlock it.',
            checkout: '/vaulthost/pricing',
          },
          { status: 402 }
        );
      }
      const hasCategory = orders.some((o) => getPlan(String(o.plan_id || ''))?.category === opts.category);
      if (hasCategory) return null;
    }

    if (opts?.category) {
      const { data: services } = await admin
        .from('hosting_services')
        .select('id, plan_id')
        .eq('user_id', user.id)
        .limit(50);
      const hasService = (services || []).some(
        (s) => getPlan(String(s.plan_id || ''))?.category === opts.category
      );
      if (hasService) return null;
    }

    const { data: memberships } = await admin
      .from('organization_members')
      .select('org_id')
      .eq('user_id', user.id)
      .eq('status', 'active');
    const { evaluateOrgBudget } = await import('@/lib/billing/orgBudgets');
    for (const row of memberships || []) {
      const orgId = String((row as { org_id?: string }).org_id || '');
      if (!orgId) continue;
      const check = await evaluateOrgBudget(admin, orgId);
      if (check?.softBlock) {
        return NextResponse.json(
          {
            error: 'This organization reached its monthly usage budget. New creates stay blocked until the next period or the owner raises the limit.',
          },
          { status: 402 }
        );
      }
    }
  } catch {
    /* fail closed */
  }

  const checkoutHint = opts?.category
    ? `/vaulthost/pricing?category=${encodeURIComponent(opts.category)}`
    : '/vaulthost/pricing';

  return NextResponse.json(
    {
      error: opts?.category
        ? `Purchase a ${opts.category.replace(/_/g, ' ')} plan before creating this resource.`
        : 'This is not on your account yet. Purchase a plan before creating it. Power actions on a server you already own are unchanged.',
      checkout: checkoutHint,
    },
    { status: 402 }
  );
}
