import { NextRequest } from 'next/server';
import { createUserScopedClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';

export const dynamic = 'force-dynamic';

/**
 * Thin cloud billing read API for SDK parity.
 * Live rows only — empty arrays when the account has no invoices/usage.
 * W1.3: user-scoped client (RLS); admins still only see own rows unless elevated via RLS policies.
 */
export async function GET(req: NextRequest) {
  const session = createUserScopedClient();
  const { data: auth, error } = await session.auth.getUser();
  if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });

  const url = new URL(req.url);
  const wantPlan = url.searchParams.get('plan') === 'true';
  const wantUsage = url.searchParams.get('usage') === 'true';

  if (wantPlan) {
    const { data: plans } = await session
      .from('hosting_plans')
      .select('id, name, price_monthly, tier, is_active')
      .eq('is_active', true)
      .limit(50);
    return ok({ plan: plans?.[0] || null, catalog: plans || [] });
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
