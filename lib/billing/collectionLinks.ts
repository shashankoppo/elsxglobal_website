/**
 * Persist Razorpay payment links for renewals, usage invoices, and failed orders.
 * service_id is optional so usage invoices can collect without a hosting row.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export type CollectionLinkKind = 'renewal' | 'usage' | 'invoice' | 'failed_payment_retry';

export async function findOpenCollectionLink(
  admin: SupabaseClient,
  opts: { invoiceId?: string | null; orderId?: string | null; serviceId?: string | null; reminderDay?: number | null }
): Promise<Record<string, unknown> | null> {
  if (opts.invoiceId) {
    const { data } = await admin
      .from('renewal_payment_links')
      .select('*')
      .eq('invoice_id', opts.invoiceId)
      .in('status', ['created', 'sent'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }
  if (opts.orderId) {
    const { data } = await admin
      .from('renewal_payment_links')
      .select('*')
      .eq('order_id', opts.orderId)
      .in('status', ['created', 'sent'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }
  if (opts.serviceId && opts.reminderDay != null) {
    const { data } = await admin
      .from('renewal_payment_links')
      .select('*')
      .eq('service_id', opts.serviceId)
      .eq('reminder_day', opts.reminderDay)
      .in('status', ['created', 'sent'])
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }
  return null;
}

export async function persistCollectionLink(
  admin: SupabaseClient,
  row: {
    userId: string;
    amountPaise: number;
    razorpayPaymentLinkId: string;
    shortUrl?: string | null;
    referenceId: string;
    invoiceId?: string | null;
    orderId?: string | null;
    serviceId?: string | null;
    reminderDay?: number | null;
    kind: CollectionLinkKind;
    status?: 'created' | 'sent';
  }
): Promise<boolean> {
  const { error } = await admin.from('renewal_payment_links').insert({
    user_id: row.userId,
    invoice_id: row.invoiceId || null,
    order_id: row.orderId || null,
    service_id: row.serviceId || null,
    reminder_day: row.reminderDay ?? 0,
    amount_paise: row.amountPaise,
    razorpay_payment_link_id: row.razorpayPaymentLinkId,
    short_url: row.shortUrl || null,
    reference_id: row.referenceId.slice(0, 40),
    kind: row.kind,
    status: row.status || 'created',
  });
  if (error) {
    console.warn('[collectionLinks] persist failed');
    return false;
  }
  return true;
}

export async function writeWalletLedger(
  admin: SupabaseClient,
  opts: {
    userId: string;
    amountPaise: number;
    balanceAfterPaise: number;
    type: string;
    description: string;
    referenceId: string;
  }
): Promise<void> {
  await admin.from('credit_ledger').insert({
    user_id: opts.userId,
    amount_paise: opts.amountPaise,
    balance_after_paise: opts.balanceAfterPaise,
    type: opts.type,
    description: opts.description,
    reference_id: opts.referenceId,
  });
}
