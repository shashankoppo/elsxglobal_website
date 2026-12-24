/**
 * Lock a staff quote at checkout. Plan, cycle, and payable total must match the quote.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export type LockedQuote = {
  id: string;
  planId: string;
  billingCycle: string;
  totalPaise: number;
  status: string;
  userId: string | null;
};

export async function loadLockedQuote(
  admin: SupabaseClient,
  quoteId: string,
  buyerUserId: string
): Promise<{ ok: true; quote: LockedQuote } | { ok: false; error: string }> {
  const id = String(quoteId || '').trim();
  if (!id) return { ok: false, error: 'Quote id is required.' };
  const { data, error } = await admin
    .from('sales_quotes')
    .select('id, plan_id, billing_cycle, total_paise, amount_paise, tax_paise, status, user_id, valid_until')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) return { ok: false, error: 'Quote not found.' };
  const status = String(data.status || '');
  if (!['sent', 'accepted'].includes(status)) {
    return { ok: false, error: 'Quote is not open for checkout.' };
  }
  if (data.valid_until && new Date(String(data.valid_until)).getTime() < Date.now()) {
    return { ok: false, error: 'Quote has expired.' };
  }
  if (data.user_id && String(data.user_id) !== buyerUserId) {
    return { ok: false, error: 'Quote is bound to another account.' };
  }
  const totalPaise =
    Math.round(Number(data.total_paise || 0)) ||
    Math.round(Number(data.amount_paise || 0) + Number(data.tax_paise || 0));
  if (totalPaise <= 0) return { ok: false, error: 'Quote total is not payable.' };
  return {
    ok: true,
    quote: {
      id: String(data.id),
      planId: String(data.plan_id || ''),
      billingCycle: String(data.billing_cycle || 'monthly'),
      totalPaise,
      status,
      userId: data.user_id ? String(data.user_id) : null,
    },
  };
}
