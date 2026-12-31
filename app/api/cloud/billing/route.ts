import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';

export const dynamic = 'force-dynamic';

/**
 * Cloud billing read API.
 * Default shape stays invoices for SDK parity.
 * snapshot=true returns the customer billing desk rows.
 * Live rows only — empty arrays when the account has no invoices/usage.
 */
export async function GET(req: NextRequest) {
  const session = createUserScopedClient();
  const { data: auth, error } = await session.auth.getUser();
  if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });

  const url = new URL(req.url);
  const wantPlan = url.searchParams.get('plan') === 'true';
  const wantUsage = url.searchParams.get('usage') === 'true';
  const wantSnapshot = url.searchParams.get('snapshot') === 'true';

  if (wantPlan) {
    const { data: plans } = await session
      .from('hosting_plans')
      .select('id, name, price_monthly, tier, is_active')
      .eq('is_active', true)
      .limit(50);
    return ok({ plan: plans?.[0] || null, catalog: plans || [] });
  }

  if (wantSnapshot) {
    try {
      const { loadCustomerBillingSnapshot } = await import('@/lib/billing/customerBillingSnapshot');
      const snapshot = await loadCustomerBillingSnapshot(session, auth.user.id, auth.user.email);
      return ok(snapshot);
    } catch {
      return err('BILLING_SNAPSHOT_FAILED', 'Billing records could not be loaded', { status: 503 });
    }
  }

  const { listBillingOwnerIds } = await import('@/lib/portal/serviceAccess');
  const ownerIds = await listBillingOwnerIds(session, auth.user.id);
  const invoicesQ = session
    .from('hosting_invoices')
    .select('id, total, status, created_at, user_id')
    .in('user_id', ownerIds)
    .order('created_at', { ascending: false })
    .limit(50);
  const { data: invoices } = await invoicesQ;

  if (wantUsage) {
    const usageQ = session
      .from('usage_records')
      .select('id, product_type, quantity, unit, amount_paise, created_at, user_id')
      .in('user_id', ownerIds)
      .order('created_at', { ascending: false })
      .limit(100);
    const { data: usage } = await usageQ;
    return ok({ usage: usage || [], invoices: invoices || [] });
  }

  return ok({ invoices: invoices || [] });
}
