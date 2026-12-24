/**
 * Collect a pending invoice: wallet first, then an automatic Razorpay payment link.
 * Does not invent a card charge when no saved instrument exists.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveRazorpayCredentials } from '@/lib/billing/paymentSettings';

export type CollectResult = {
  invoiceId: string;
  collected: boolean;
  method: 'wallet' | 'payment_link' | 'none';
  shortUrl?: string | null;
};

async function walletBalancePaise(admin: SupabaseClient, userId: string): Promise<number> {
  const { data } = await admin
    .from('credit_balances')
    .select('balance_paise')
    .eq('user_id', userId)
    .maybeSingle();
  return Math.max(0, Math.round(Number(data?.balance_paise || 0)));
}

export async function collectPendingInvoice(
  admin: SupabaseClient,
  invoice: { id: string; user_id: string; total?: number | null; user_email?: string | null }
): Promise<CollectResult> {
  const invoiceId = String(invoice.id);
  const userId = String(invoice.user_id);
  const totalPaise = Math.round(Number(invoice.total || 0) * 100);
  if (!invoiceId || !userId || totalPaise <= 0) {
    return { invoiceId, collected: false, method: 'none' };
  }

  const balance = await walletBalancePaise(admin, userId);
  if (balance >= totalPaise) {
    const { debitWalletPaise } = await import('@/lib/billing/atomicCommit');
    const debit = await debitWalletPaise(admin, userId, totalPaise);
    if (debit.ok) {
      await admin
        .from('hosting_invoices')
        .update({
          status: 'paid',
          payment_method: 'wallet_auto',
          paid_at: new Date().toISOString(),
        })
        .eq('id', invoiceId)
        .eq('status', 'pending');
      return { invoiceId, collected: true, method: 'wallet' };
    }
  }

  const { data: settings } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
  const creds = resolveRazorpayCredentials(settings || null);
  if (!creds.enabled || !creds.keyId || !creds.keySecret) {
    return { invoiceId, collected: false, method: 'none' };
  }

  const site = String(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com').replace(/\/$/, '');
  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: Math.max(100, totalPaise),
      currency: 'INR',
      accept_partial: false,
      description: `VaultHost invoice ${invoiceId}`.slice(0, 200),
      reference_id: invoiceId.slice(0, 40),
      reminder_enable: true,
      notify: { email: true, sms: false },
      customer: invoice.user_email ? { email: invoice.user_email } : undefined,
      callback_url: `${site}/portal/billing/`,
      callback_method: 'get',
    }),
  });
  if (!res.ok) return { invoiceId, collected: false, method: 'none' };
  const json = (await res.json()) as { short_url?: string };
  await admin
    .from('hosting_invoices')
    .update({
      payment_method: 'razorpay_auto_link',
      notes: json.short_url || null,
    })
    .eq('id', invoiceId);
  return { invoiceId, collected: false, method: 'payment_link', shortUrl: json.short_url || null };
}
