/**
 * After an exceptional order refund, reverse reseller books from the original ledger rows.
 * Commission clawback and wholesale credit reversal are idempotent per order.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { clawbackCommissionForOrder, postLedgerEntry } from './ledger';

export async function syncResellerBooksAfterRefund(
  admin: SupabaseClient,
  order: { id?: unknown; reseller_id?: unknown; sold_by_reseller_id?: unknown },
  createdBy?: string,
): Promise<{ clawedBack: boolean; creditReversed: boolean }> {
  const orderId = String(order.id || '').trim();
  const resellerId = String(order.reseller_id || order.sold_by_reseller_id || '').trim();
  if (!orderId || !resellerId) return { clawedBack: false, creditReversed: false };

  let clawedBack = false;
  let creditReversed = false;

  const { data: accrual } = await admin
    .from('reseller_ledger_entries')
    .select('amount_paise')
    .eq('idempotency_key', `commission:accrual:${orderId}`)
    .maybeSingle();
  const accrued = Math.abs(Math.round(Number(accrual?.amount_paise || 0)));
  if (accrued > 0) {
    await clawbackCommissionForOrder(admin, {
      resellerId,
      orderId,
      amountPaise: accrued,
      createdBy,
    });
    clawedBack = true;
  }

  const { data: drawdown } = await admin
    .from('reseller_ledger_entries')
    .select('amount_paise')
    .eq('idempotency_key', `credit:drawdown:${orderId}`)
    .maybeSingle();
  const drawn = Math.abs(Math.round(Number(drawdown?.amount_paise || 0)));
  if (drawn > 0) {
    await postLedgerEntry(admin, {
      resellerId,
      accountType: 'credit',
      entryType: 'repayment',
      amountPaise: -drawn,
      idempotencyKey: `credit:reversal:${orderId}`,
      referenceType: 'order',
      referenceId: orderId,
      createdBy,
      note: 'Wholesale credit reversed after refund',
    });
    creditReversed = true;
  }

  return { clawedBack, creditReversed };
}
