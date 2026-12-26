/**
 * Atomic coupon increment and wallet debit. Prefer SQL functions; fall back to
 * compare-and-swap updates so two fulfillments cannot over-redeem.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export async function commitCouponUse(
  admin: SupabaseClient,
  code: string
): Promise<boolean> {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return false;
  const rpc = await admin.rpc('increment_coupon_use', { p_code: normalized });
  if (!rpc.error && rpc.data === true) return true;

  const { data: row } = await admin
    .from('hosting_coupons')
    .select('id, current_uses, max_uses')
    .eq('code', normalized)
    .maybeSingle();
  if (!row?.id) return false;
  const current = Number(row.current_uses || 0);
  if (row.max_uses != null && current >= Number(row.max_uses)) return false;
  const { data: updated } = await admin
    .from('hosting_coupons')
    .update({ current_uses: current + 1 })
    .eq('id', row.id)
    .eq('current_uses', current)
    .select('id')
    .maybeSingle();
  return Boolean(updated?.id);
}

export async function debitWalletPaise(
  admin: SupabaseClient,
  userId: string,
  deductPaise: number
): Promise<{ ok: boolean; balanceAfter: number }> {
  const amount = Math.round(Number(deductPaise) || 0);
  if (!userId || amount <= 0) return { ok: false, balanceAfter: 0 };
  const rpc = await admin.rpc('debit_wallet_paise', {
    p_user_id: userId,
    p_paise: amount,
  });
  if (!rpc.error && rpc.data != null) {
    return { ok: true, balanceAfter: Number(rpc.data) };
  }

  const { data: bal } = await admin
    .from('credit_balances')
    .select('balance_paise')
    .eq('user_id', userId)
    .maybeSingle();
  const current = Number(bal?.balance_paise || 0);
  if (current < amount) return { ok: false, balanceAfter: current };
  const next = current - amount;
  const { data: updated } = await admin
    .from('credit_balances')
    .update({ balance_paise: next, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('balance_paise', current)
    .gte('balance_paise', amount)
    .select('balance_paise')
    .maybeSingle();
  if (!updated) return { ok: false, balanceAfter: current };
  return { ok: true, balanceAfter: Number(updated.balance_paise) };
}

export async function creditWalletPaise(
  admin: SupabaseClient,
  userId: string,
  creditPaise: number
): Promise<{ ok: boolean; balanceAfter: number }> {
  const amount = Math.round(Number(creditPaise) || 0);
  if (!userId || amount <= 0) return { ok: false, balanceAfter: 0 };
  const { data: bal } = await admin
    .from('credit_balances')
    .select('balance_paise')
    .eq('user_id', userId)
    .maybeSingle();
  const current = Number(bal?.balance_paise || 0);
  const next = current + amount;
  if (!bal) {
    const { error } = await admin.from('credit_balances').insert({
      user_id: userId,
      balance_paise: next,
    });
    return { ok: !error, balanceAfter: error ? current : next };
  }
  const { data: updated } = await admin
    .from('credit_balances')
    .update({ balance_paise: next, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('balance_paise', current)
    .select('balance_paise')
    .maybeSingle();
  if (!updated) return { ok: false, balanceAfter: current };
  return { ok: true, balanceAfter: Number(updated.balance_paise) };
}
