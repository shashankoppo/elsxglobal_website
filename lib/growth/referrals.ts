/**
 * Customer→customer referrals. Rewards commit only after order claim (fulfillOrder).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const DEFAULT_REWARD_PAISE = Number(process.env.REFERRAL_REWARD_PAISE || 20000); // ₹200
const MIN_ORDER_INR = Number(process.env.REFERRAL_MIN_ORDER_INR || 500);

function genCode(): string {
  return `VH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export const REFERRAL_REWARD_SELECT =
  'id, attribution_id, referrer_user_id, order_id, amount_paise, status, created_at, settled_at';

export function publicReferralReward(row: Record<string, unknown> | null | undefined) {
  if (!row) return null;
  return {
    id: row.id ?? null,
    attribution_id: row.attribution_id ?? null,
    referrer_user_id: row.referrer_user_id ?? null,
    order_id: row.order_id ?? null,
    amount_paise: row.amount_paise ?? 0,
    status: row.status ?? null,
    created_at: row.created_at ?? null,
    settled_at: row.settled_at ?? null,
  };
}

export async function ensureReferralCode(
  client: SupabaseClient,
  userId: string
): Promise<{ code: string; id: string }> {
  const { data: existing } = await client
    .from('referral_codes')
    .select('id, code')
    .eq('user_id', userId)
    .maybeSingle();
  if (existing?.code) return { code: String(existing.code), id: String(existing.id) };

  for (let i = 0; i < 5; i++) {
    const code = genCode();
    const { data, error } = await client
      .from('referral_codes')
      .insert({ user_id: userId, code, active: true })
      .select('id, code')
      .maybeSingle();
    if (!error && data) return { code: String(data.code), id: String(data.id) };
  }
  throw new Error('Unable to create referral code');
}

export async function resolveReferralCode(
  admin: SupabaseClient,
  code: string
): Promise<{ codeId: string; referrerUserId: string } | null> {
  const normalized = String(code || '')
    .trim()
    .toUpperCase();
  if (!normalized) return null;
  const { data } = await admin
    .from('referral_codes')
    .select('id, user_id, active')
    .eq('code', normalized)
    .maybeSingle();
  if (!data || !data.active) return null;
  return { codeId: String(data.id), referrerUserId: String(data.user_id) };
}

/** Attribute referee at checkout create — no reward yet. */
export async function attributeReferralOnCheckout(
  admin: SupabaseClient,
  input: {
    referralCode: string;
    refereeUserId: string;
    orderId: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const resolved = await resolveReferralCode(admin, input.referralCode);
  if (!resolved) return { ok: false, error: 'Invalid referral code' };
  if (resolved.referrerUserId === input.refereeUserId) {
    return { ok: false, error: 'Self-referral blocked' };
  }

  const { data: prior } = await admin
    .from('referral_attributions')
    .select('id')
    .eq('referee_user_id', input.refereeUserId)
    .maybeSingle();
  if (prior) {
    // Already attributed — still stamp order for audit
    await admin
      .from('hosting_orders')
      .update({ referral_code: input.referralCode.trim().toUpperCase() })
      .eq('id', input.orderId);
    return { ok: true };
  }

  const { error } = await admin.from('referral_attributions').insert({
    code_id: resolved.codeId,
    referrer_user_id: resolved.referrerUserId,
    referee_user_id: input.refereeUserId,
    order_id: input.orderId,
  });
  if (error) return { ok: false, error: error.message };

  await admin
    .from('hosting_orders')
    .update({ referral_code: input.referralCode.trim().toUpperCase() })
    .eq('id', input.orderId);

  return { ok: true };
}

/** After atomic claim — create pending reward once. */
export async function commitReferralRewardAfterClaim(
  admin: SupabaseClient,
  orderId: string,
  orderTotalInr: number
): Promise<void> {
  if (orderTotalInr < MIN_ORDER_INR) return;

  const { data: order } = await admin
    .from('hosting_orders')
    .select('id, user_id, referral_code')
    .eq('id', orderId)
    .maybeSingle();
  if (!order?.referral_code) return;

  const { data: attr } = await admin
    .from('referral_attributions')
    .select('id, referrer_user_id')
    .eq('order_id', orderId)
    .maybeSingle();

  let attribution = attr;
  if (!attribution) {
    const { data: byUser } = await admin
      .from('referral_attributions')
      .select('id, referrer_user_id')
      .eq('referee_user_id', order.user_id)
      .maybeSingle();
    attribution = byUser;
    if (attribution) {
      await admin
        .from('referral_attributions')
        .update({ order_id: orderId })
        .eq('id', attribution.id);
    }
  }
  if (!attribution) return;

  const { data: existing } = await admin
    .from('referral_rewards')
    .select('id')
    .eq('attribution_id', attribution.id)
    .maybeSingle();
  if (existing) return;

  await admin.from('referral_rewards').insert({
    attribution_id: attribution.id,
    referrer_user_id: attribution.referrer_user_id,
    order_id: orderId,
    amount_paise: DEFAULT_REWARD_PAISE,
    status: 'pending',
  });
}

export async function listReferrerRewards(client: SupabaseClient, userId: string) {
  const { data } = await client
    .from('referral_rewards')
    .select(REFERRAL_REWARD_SELECT)
    .eq('referrer_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(100);
  return data || [];
}

export async function creditReferralReward(
  admin: SupabaseClient,
  rewardId: string
): Promise<{ ok: boolean; error?: string }> {
  const { data: reward } = await admin
    .from('referral_rewards')
    .select('*')
    .eq('id', rewardId)
    .maybeSingle();
  if (!reward || reward.status !== 'pending') {
    return { ok: false, error: 'Reward not pending' };
  }

  // Best-effort wallet credit table if present
  try {
    await admin.from('wallet_ledger').insert({
      user_id: reward.referrer_user_id,
      amount_paise: reward.amount_paise,
      entry_type: 'referral_reward',
      reference_id: reward.id,
      note: 'Referral reward credit',
    });
  } catch {
    try {
      await admin.from('user_credits').insert({
        user_id: reward.referrer_user_id,
        amount: Number(reward.amount_paise) / 100,
        source: 'referral',
        reference_id: reward.id,
      });
    } catch {
      /* credit tables may differ — still mark credited for staff payout */
    }
  }

  await admin
    .from('referral_rewards')
    .update({ status: 'credited', settled_at: new Date().toISOString() })
    .eq('id', rewardId);

  return { ok: true };
}

export function referralRewardPaise(): number {
  return DEFAULT_REWARD_PAISE;
}
