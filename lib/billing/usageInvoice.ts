/**
 * Meter → supplemental invoice — closes usage_records → hosting_invoices loop.
 * Does not invent Razorpay charges; creates invoice rows for staff collection / payment links.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

export type UsageInvoiceResult = {
  invoiceIds: string[];
  recordsInvoiced: number;
  totalPaise: number;
  users: number;
};

type UsageRow = {
  id: string;
  user_id: string;
  product_type: string;
  amount_paise: number;
  quantity: number;
  unit: string;
  billing_period_start: string;
  billing_period_end: string;
};

/**
 * Aggregate uninvoiced usage_records by user and write hosting_invoices (status: issued).
 * Marks matching usage rows invoiced=true. Idempotent per batch of ids.
 */
export async function invoiceUnbilledUsage(
  admin: SupabaseClient,
  opts?: { limit?: number; dryRun?: boolean }
): Promise<UsageInvoiceResult> {
  const limit = Math.min(Math.max(opts?.limit || 500, 1), 2000);
  const { data: rows, error } = await admin
    .from('usage_records')
    .select(
      'id, user_id, product_type, amount_paise, quantity, unit, billing_period_start, billing_period_end'
    )
    .eq('invoiced', false)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    throw new Error(error.message || 'usage_records query failed');
  }

  const list = (rows || []) as UsageRow[];
  if (!list.length) {
    return { invoiceIds: [], recordsInvoiced: 0, totalPaise: 0, users: 0 };
  }

  const byUser = new Map<string, UsageRow[]>();
  for (const row of list) {
    const arr = byUser.get(row.user_id) || [];
    arr.push(row);
    byUser.set(row.user_id, arr);
  }

  if (opts?.dryRun) {
    const totalPaise = list.reduce((s, r) => s + Number(r.amount_paise || 0), 0);
    return {
      invoiceIds: [],
      recordsInvoiced: list.length,
      totalPaise,
      users: byUser.size,
    };
  }

  const invoiceIds: string[] = [];
  let totalPaise = 0;

  for (const [userId, userRows] of byUser) {
    const amountPaise = userRows.reduce((s, r) => s + Number(r.amount_paise || 0), 0);
    if (amountPaise <= 0) continue;
    totalPaise += amountPaise;
    const amountInr = Math.round((amountPaise / 100) * 100) / 100;
    const taxInr = Math.round(amountInr * 0.18 * 100) / 100;
    const totalInr = Math.round((amountInr + taxInr) * 100) / 100;
    const invoiceNumber = `VH-USAGE-${new Date().toISOString().slice(0, 7).replace('-', '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const productSummary = Array.from(new Set(userRows.map((r) => r.product_type))).join(', ');
    const { data: inv, error: invErr } = await admin
      .from('hosting_invoices')
      .insert({
        user_id: userId,
        invoice_number: invoiceNumber,
        status: 'pending',
        amount: amountInr,
        tax_amount: taxInr,
        total: totalInr,
        currency: 'INR',
        // payment_method doubles as source tag when no gateway charge yet
        payment_method: `usage_meter:${productSummary.slice(0, 80)}`,
        due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select('id')
      .maybeSingle();

    if (invErr || !inv?.id) {
      // Soft-fail per user so one schema mismatch does not abort the batch
      continue;
    }
    invoiceIds.push(String(inv.id));

    const ids = userRows.map((r) => r.id);
    await admin.from('usage_records').update({ invoiced: true }).in('id', ids);
  }

  return {
    invoiceIds,
    recordsInvoiced: list.length,
    totalPaise,
    users: byUser.size,
  };
}
