/**
 * Wallet top-up: Razorpay order for a prepaid balance credit.
 * Verify and webhook both call settleWalletTopup so a browser close still credits once.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { amountsMatch } from '@/lib/billing/paymentAmount';
import { getRazorpayCredentials } from '@/lib/billing/paymentSettings';
import { creditWalletPaise } from '@/lib/billing/atomicCommit';
import { writeWalletLedger } from '@/lib/billing/collectionLinks';

export const WALLET_TOPUP_MIN_PAISE = 100;
export const WALLET_TOPUP_MAX_PAISE = 10_000_000;

export function normalizeTopupPaise(value: unknown): number {
  const amount = Math.round(Number(value) || 0);
  if (amount < WALLET_TOPUP_MIN_PAISE || amount > WALLET_TOPUP_MAX_PAISE) return 0;
  return amount;
}

export async function createWalletTopupCharge(
  admin: SupabaseClient,
  opts: { walletUserId: string; payerUserId: string; amountPaise: number; customerEmail?: string | null }
): Promise<
  | { ok: true; topupId: string; razorpayOrderId: string; amount: number; currency: string; keyId: string }
  | { ok: false; error: string; status: number }
> {
  const amountPaise = normalizeTopupPaise(opts.amountPaise);
  if (!opts.walletUserId || !opts.payerUserId || !amountPaise) {
    return { ok: false, error: 'Top-up amount must be between ₹1 and ₹1,00,000', status: 400 };
  }
  const creds = await getRazorpayCredentials();
  if (!creds.enabled || !creds.keyId || !creds.keySecret) {
    return { ok: false, error: 'Razorpay checkout is not configured', status: 503 };
  }

  const { data: inserted, error: insertError } = await admin
    .from('wallet_topups')
    .insert({
      user_id: opts.walletUserId,
      payer_user_id: opts.payerUserId,
      amount_paise: amountPaise,
      status: 'pending',
    })
    .select('id')
    .maybeSingle();
  if (insertError || !inserted?.id) {
    return { ok: false, error: 'Wallet top-up could not be started', status: 500 };
  }

  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: String(inserted.id).replace(/-/g, '').slice(0, 40),
      notes: {
        kind: 'wallet_topup',
        topup_id: String(inserted.id),
        user_id: opts.walletUserId,
      },
    }),
  });
  if (!res.ok) {
    await admin.from('wallet_topups').update({ status: 'failed' }).eq('id', inserted.id);
    return { ok: false, error: 'Unable to start wallet top-up. Contact support.', status: 502 };
  }
  const order = (await res.json()) as { id?: string; amount?: number; currency?: string };
  if (!order.id) {
    await admin.from('wallet_topups').update({ status: 'failed' }).eq('id', inserted.id);
    return { ok: false, error: 'Unable to start wallet top-up. Contact support.', status: 502 };
  }
  await admin
    .from('wallet_topups')
    .update({ razorpay_order_id: order.id })
    .eq('id', inserted.id);

  return {
    ok: true,
    topupId: String(inserted.id),
    razorpayOrderId: order.id,
    amount: Number(order.amount || amountPaise),
    currency: String(order.currency || 'INR'),
    keyId: creds.keyId,
  };
}

export async function settleWalletTopup(
  admin: SupabaseClient,
  opts: {
    topupId?: string | null;
    razorpayOrderId: string;
    paymentId: string;
    paidPaise: number;
  }
): Promise<{ handled: boolean; success: boolean; error?: string; status?: number }> {
  let query = admin.from('wallet_topups').select('*');
  if (opts.topupId) query = query.eq('id', opts.topupId);
  else query = query.eq('razorpay_order_id', opts.razorpayOrderId);
  const { data: topup } = await query.maybeSingle();
  if (!topup?.id) return { handled: false, success: false };

  if (String(topup.razorpay_order_id || '') !== opts.razorpayOrderId) {
    return { handled: true, success: false, error: 'Top-up transaction mismatch', status: 400 };
  }
  if (!amountsMatch(opts.paidPaise, topup.amount_paise)) {
    return { handled: true, success: false, error: 'Paid amount does not match the top-up.', status: 409 };
  }
  if (String(topup.status) === 'paid') {
    await afterWalletTopupSettled(admin, {
      userId: String(topup.user_id),
      amountPaise: Number(topup.amount_paise),
      topupId: String(topup.id),
      paymentId: opts.paymentId,
    });
    return { handled: true, success: true };
  }

  const { data: claimed } = await admin
    .from('wallet_topups')
    .update({
      status: 'paid',
      razorpay_payment_id: opts.paymentId,
      paid_at: new Date().toISOString(),
    })
    .eq('id', topup.id)
    .eq('status', 'pending')
    .select('id, user_id, amount_paise')
    .maybeSingle();

  if (!claimed?.id) {
    const { data: again } = await admin.from('wallet_topups').select('status').eq('id', topup.id).maybeSingle();
    if (String(again?.status) === 'paid') {
      await afterWalletTopupSettled(admin, {
        userId: String(topup.user_id),
        amountPaise: Number(topup.amount_paise),
        topupId: String(topup.id),
        paymentId: opts.paymentId,
      });
      return { handled: true, success: true };
    }
    return { handled: true, success: false, error: 'Wallet top-up could not be claimed', status: 503 };
  }

  const credit = await creditWalletPaise(admin, String(claimed.user_id), Number(claimed.amount_paise));
  if (!credit.ok) {
    await admin.from('wallet_topups').update({ status: 'pending', razorpay_payment_id: null, paid_at: null }).eq('id', claimed.id);
    return { handled: true, success: false, error: 'Wallet credit failed', status: 503 };
  }
  await writeWalletLedger(admin, {
    userId: String(claimed.user_id),
    amountPaise: Number(claimed.amount_paise),
    balanceAfterPaise: credit.balanceAfter,
    type: 'topup',
    description: `Wallet top-up ${claimed.id}`,
    referenceId: String(claimed.id),
  });
  await afterWalletTopupSettled(admin, {
    userId: String(claimed.user_id),
    amountPaise: Number(claimed.amount_paise),
    topupId: String(claimed.id),
    paymentId: opts.paymentId,
  });
  return { handled: true, success: true };
}

async function afterWalletTopupSettled(
  admin: SupabaseClient,
  input: { userId: string; amountPaise: number; topupId: string; paymentId: string },
): Promise<void> {
  const { announceWalletTopup } = await import('@/lib/billing/lifecycleNotify');
  await announceWalletTopup(admin, input).catch(() => undefined);
  try {
    const { data: open } = await admin
      .from('hosting_invoices')
      .select('id, user_id, total')
      .eq('user_id', input.userId)
      .in('status', ['pending', 'draft', 'unpaid', 'overdue'])
      .order('due_date', { ascending: true })
      .limit(8);
    const { collectPendingInvoice } = await import('@/lib/billing/collectInvoice');
    for (const invoice of open || []) {
      await collectPendingInvoice(admin, {
        id: String(invoice.id),
        user_id: String(invoice.user_id || input.userId),
        total: invoice.total,
      }).catch(() => undefined);
    }
  } catch {
    /* wallet credit already succeeded; collection retries on the next collector run */
  }
}
