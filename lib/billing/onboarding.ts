export const NEW_CUSTOMER_PAUSE_MESSAGE =
  'We are not onboarding new customers for a while. Your account is ready. Please try purchasing again later.';

const PRIOR_PURCHASE = ['paid', 'provisioning', 'active', 'completed', 'pending_provisioning'];

export async function newCustomerPurchaseBlock(admin: {
  from: (table: string) => any;
}, userId: string): Promise<string | null> {
  let open = true;
  try {
    const { data } = await admin.from('site_settings').select('new_customer_purchases_open').eq('id', 1).maybeSingle();
    if (data && data.new_customer_purchases_open === false) open = false;
  } catch {
    return null;
  }
  if (open) return null;

  try {
    const { data: prior } = await admin
      .from('hosting_orders')
      .select('id')
      .eq('user_id', userId)
      .in('status', PRIOR_PURCHASE)
      .limit(1);
    if (prior && prior.length > 0) return null;
  } catch {
    return NEW_CUSTOMER_PAUSE_MESSAGE;
  }
  return NEW_CUSTOMER_PAUSE_MESSAGE;
}
