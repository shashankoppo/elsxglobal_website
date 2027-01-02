import { NextResponse } from 'next/server';
import { isStaffAdminFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { createServiceClient } from '@/lib/supabase/server';
import type { PlanCategory } from '@/lib/platform/plan-registry';
import { categoriesFromOwnedRows, type OwnedPlanRecord } from '@/lib/portal/entitlements';
import type { ActionIntent } from '@/lib/action-gateway/types';

export function categoryFromGatewayIntent(intent: Pick<ActionIntent, 'targetService' | 'resourceUri'>): PlanCategory | undefined {
  const uri = String(intent.resourceUri || '').toLowerCase();
  const svc = intent.targetService;
  if (uri.includes('database://') || uri.includes('managed-db') || svc === 'database') return 'managed_db';
  if (uri.includes('dns') || svc === 'dns') return 'dns';
  if (uri.includes('storage') || svc === 'storage') return 'object_storage';
  if (uri.includes('analytics')) return 'analytics';
  if (uri.includes('ai') || svc === 'ai_gateway') return 'ai_services';
  if (uri.includes('worker') || uri.includes('edge')) return 'edge_compute';
  if (uri.includes('container')) return 'containers';
  if (uri.includes('tunnel')) return 'tunnels';
  if (uri.includes('pages') || uri.includes('/pages')) return 'pages';
  if (uri.includes('kv')) return 'kv_store';
  if (uri.includes('queue')) return 'queues';
  if (uri.includes('vpn')) return 'cloud_vpn';
  if (svc === 'compute') return 'vps';
  if (svc === 'network') return 'tunnels';
  return undefined;
}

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
const ANY_CLOUD_CATEGORIES = new Set<PlanCategory>([
  'edge_compute',
  'object_storage',
  'ai_services',
  'analytics',
  'containers',
  'managed_db',
  'dns',
  'tunnels',
  'pages',
  'kv_store',
  'queues',
  'cdn',
  'waf',
  'privacy',
]);

function hasAnyCloudCategory(rows: OwnedPlanRecord[]): boolean {
  const categories = categoriesFromOwnedRows(rows);
  for (const category of categories) {
    if (ANY_CLOUD_CATEGORIES.has(category)) return true;
  }
  return false;
}

export async function blockUnpaidCloudCreate(
  user: Identity | null,
  opts?: { category?: PlanCategory; anyCloud?: boolean }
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
    const ownerIds = [user.id];
    const { data: seats } = await admin
      .from('iam_bindings')
      .select('entity_id, role, status')
      .eq('user_id', user.id)
      .eq('entity_type', 'customer');
    for (const row of seats || []) {
      const role = String((row as { role?: string }).role || '').toLowerCase();
      const status = String((row as { status?: string }).status || 'active').toLowerCase();
      const ownerId = String((row as { entity_id?: string }).entity_id || '');
      if (role === 'operator' && status === 'active' && ownerId && !ownerIds.includes(ownerId)) {
        ownerIds.push(ownerId);
      }
    }
    const { data: orders } = await admin
      .from('hosting_orders')
      .select('id, plan_id, plan_name, plan_tier, notes')
      .in('user_id', ownerIds)
      .in('status', ENTITLED_ORDER)
      .limit(50);

    if (orders && orders.length > 0) {
      if (opts?.anyCloud && hasAnyCloudCategory(orders as OwnedPlanRecord[])) return null;
      if (!opts?.category && !opts?.anyCloud) {
        return NextResponse.json(
          {
            error: 'This create needs a matching paid plan category. A different product on the account does not unlock it.',
            checkout: '/vaulthost/pricing',
          },
          { status: 402 }
        );
      }
      if (opts?.category) {
        const hasCategory = categoriesFromOwnedRows(orders as OwnedPlanRecord[]).has(opts.category);
        if (hasCategory) return null;
      }
    }

    if (opts?.category || opts?.anyCloud) {
      const { data: services } = await admin
        .from('hosting_services')
        .select('id, plan_id, plan_name, tier, specs_json')
        .in('user_id', ownerIds)
        .limit(50);
      if (opts?.anyCloud && hasAnyCloudCategory((services || []) as OwnedPlanRecord[])) return null;
      if (opts?.category) {
        const hasService = categoriesFromOwnedRows((services || []) as OwnedPlanRecord[]).has(opts.category);
        if (hasService) return null;
      }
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
