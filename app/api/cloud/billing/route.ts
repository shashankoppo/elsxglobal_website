import { NextRequest } from 'next/server';
import { createUserScopedClient, createServiceClient } from '@/lib/supabase/server';
import { ok, err } from '@/lib/core/api-response';

export const dynamic = 'force-dynamic';

/**
 * Thin cloud billing read API for SDK parity.
 * Live rows only — empty arrays when the account has no invoices/usage.
 */
export async function GET(req: NextRequest) {
  const session = createUserScopedClient();
  const { data: auth, error } = await session.auth.getUser();
  if (error || !auth.user) return err('UNAUTHORIZED', 'Sign in required', { status: 401 });

  const url = new URL(req.url);
  const wantPlan = url.searchParams.get('plan') === 'true';
  const wantUsage = url.searchParams.get('usage') === 'true';
  const admin = createServiceClient();
  const isAdmin = auth.user.app_metadata?.role === 'admin';

  if (wantPlan) {
    const { data: plans } = await admin
      .from('hosting_plans')
      .select('id, name, price_monthly, tier, is_active')
      .eq('is_active', true)
      .limit(50);
    return ok({ plan: plans?.[0] || null, catalog: plans || [] });
  }

  let invoicesQ = admin
    .from('hosting_invoices')
    .select('id, total_amount, status, created_at, user_id')
    .order('created_at', { ascending: false })
    .limit(50);
  if (!isAdmin) invoicesQ = invoicesQ.eq('user_id', auth.user.id);
  const { data: invoices } = await invoicesQ;

  if (wantUsage) {
    let usageQ = admin
      .from('usage_records')
      .select('id, product_type, quantity, unit, amount_paise, created_at, user_id')
      .order('created_at', { ascending: false })
      .limit(100);
    if (!isAdmin) usageQ = usageQ.eq('user_id', auth.user.id);
    const { data: usage } = await usageQ;
    return ok({ usage: usage || [], invoices: invoices || [] });
  }

  return ok({ invoices: invoices || [] });
}
