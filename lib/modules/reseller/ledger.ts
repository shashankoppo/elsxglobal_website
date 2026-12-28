/**
 * Reseller dual-track ledger — posts only via reseller_ledger_post RPC.
 * Never mutates commission_payable_paise / credit_used_paise directly (ADR-009).
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { InsufficientCreditError, DomainError } from '@/lib/modules/errors';

export type LedgerAccountType = 'commission' | 'credit';
export type LedgerEntryType =
  | 'accrual'
  | 'payout'
  | 'clawback'
  | 'drawdown'
  | 'repayment'
  | 'adjustment'
  | 'offset';

export interface LedgerPostInput {
  resellerId: string;
  accountType: LedgerAccountType;
  entryType: LedgerEntryType;
  amountPaise: number;
  idempotencyKey: string;
  referenceType?: 'order' | 'payout' | 'manual' | 'invite' | 'offset';
  referenceId?: string;
  createdBy?: string;
  note?: string;
}

export interface LedgerEntry {
  id: string;
  reseller_id: string;
  account_type: LedgerAccountType;
  entry_type: LedgerEntryType;
  amount_paise: number;
  idempotency_key: string;
  reference_type: string | null;
  reference_id: string | null;
  created_at: string;
}

export async function postLedgerEntry(
  admin: SupabaseClient,
  input: LedgerPostInput
): Promise<LedgerEntry> {
  const { data, error } = await admin.rpc('reseller_ledger_post', {
    p_reseller_id: input.resellerId,
    p_account_type: input.accountType,
    p_entry_type: input.entryType,
    p_amount_paise: input.amountPaise,
    p_idempotency_key: input.idempotencyKey,
    p_reference_type: input.referenceType ?? null,
    p_reference_id: input.referenceId ?? null,
    p_created_by: input.createdBy ?? null,
    p_note: input.note ?? null,
  });

  if (error) {
    const msg = error.message || '';
    if (msg.includes('insufficient-credit')) {
      throw new InsufficientCreditError();
    }
    if (msg.includes('reseller-missing')) {
      throw new DomainError('not_found', 'Reseller not found', 404);
    }
    throw new DomainError('validation', 'Ledger post failed', 503);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return row as LedgerEntry;
}

/** Accrue commission after successful claim — idempotent per order. */
export async function accrueCommissionForOrder(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    orderId: string;
    orderTotalPaise: number;
    marginPercent: number;
    createdBy?: string;
  }
): Promise<LedgerEntry | null> {
  if (!opts.resellerId || opts.orderTotalPaise <= 0) return null;
  const commission = Math.max(
    0,
    Math.round((opts.orderTotalPaise * Number(opts.marginPercent || 0)) / 100)
  );
  if (commission <= 0) return null;

  return postLedgerEntry(admin, {
    resellerId: opts.resellerId,
    accountType: 'commission',
    entryType: 'accrual',
    amountPaise: commission,
    idempotencyKey: `commission:accrual:${opts.orderId}`,
    referenceType: 'order',
    referenceId: opts.orderId,
    createdBy: opts.createdBy,
    note: `Margin ${opts.marginPercent}% on order`,
  });
}

export async function clawbackCommissionForOrder(
  admin: SupabaseClient,
  opts: { resellerId: string; orderId: string; amountPaise: number; createdBy?: string }
): Promise<LedgerEntry> {
  return postLedgerEntry(admin, {
    resellerId: opts.resellerId,
    accountType: 'commission',
    entryType: 'clawback',
    amountPaise: -Math.abs(opts.amountPaise),
    idempotencyKey: `commission:clawback:${opts.orderId}`,
    referenceType: 'order',
    referenceId: opts.orderId,
    createdBy: opts.createdBy,
    note: 'Clawback after refund/void',
  });
}

export async function drawdownCredit(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    orderId: string;
    amountPaise: number;
    createdBy?: string;
  }
): Promise<LedgerEntry> {
  return postLedgerEntry(admin, {
    resellerId: opts.resellerId,
    accountType: 'credit',
    entryType: 'drawdown',
    amountPaise: Math.abs(opts.amountPaise),
    idempotencyKey: `credit:drawdown:${opts.orderId}`,
    referenceType: 'order',
    referenceId: opts.orderId,
    createdBy: opts.createdBy,
    note: 'Credit-funded order-on-behalf',
  });
}

export async function repayCredit(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    amountPaise: number;
    repaymentKey: string;
    createdBy?: string;
    note?: string;
  }
): Promise<LedgerEntry> {
  return postLedgerEntry(admin, {
    resellerId: opts.resellerId,
    accountType: 'credit',
    entryType: 'repayment',
    amountPaise: -Math.abs(opts.amountPaise),
    idempotencyKey: `credit:repayment:${opts.repaymentKey}`,
    referenceType: 'manual',
    referenceId: opts.repaymentKey,
    createdBy: opts.createdBy,
    note: opts.note || 'Staff-recorded wholesale repayment',
  });
}

export async function postPayoutLedger(
  admin: SupabaseClient,
  opts: {
    resellerId: string;
    payoutId: string;
    netPaidPaise: number;
    createdBy?: string;
    note?: string;
  }
): Promise<LedgerEntry> {
  return postLedgerEntry(admin, {
    resellerId: opts.resellerId,
    accountType: 'commission',
    entryType: 'payout',
    amountPaise: -Math.abs(opts.netPaidPaise),
    idempotencyKey: `commission:payout:${opts.payoutId}`,
    referenceType: 'payout',
    referenceId: opts.payoutId,
    createdBy: opts.createdBy,
    note: opts.note || 'Staff-recorded payout',
  });
}

export async function listLedger(
  admin: SupabaseClient,
  resellerId: string,
  limit = 50
): Promise<LedgerEntry[]> {
  const { data } = await admin
    .from('reseller_ledger_entries')
    .select(
      'id, reseller_id, account_type, entry_type, amount_paise, idempotency_key, reference_type, reference_id, created_at'
    )
    .eq('reseller_id', resellerId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data || []) as LedgerEntry[];
}
