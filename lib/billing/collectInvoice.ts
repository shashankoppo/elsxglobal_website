/**
 * Collect a pending invoice: wallet first, then an automatic Razorpay payment link.
 * Does not invent a card charge when no saved instrument exists.
 * Renewal invoices extend the related service. Usage invoices mark paid without a service period.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveRazorpayCredentials } from '@/lib/billing/paymentSettings';
import { inrToPaise } from '@/lib/billing/paymentAmount';
import { extendPaidRenewal } from '@/lib/billing/subscriptionLifecycle';
import { findOpenCollectionLink, persistCollectionLink, writeWalletLedger } from '@/lib/billing/collectionLinks';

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

async function extendInvoiceService(
  admin: SupabaseClient,
  invoiceId: string,
  userId: string
): Promise<boolean> {
  const { data: invoice } = await admin
    .from('hosting_invoices')
    .select('id, subscription_id, order_id, user_id, total')
    .eq('id', invoiceId)
    .maybeSingle();
  if (!invoice?.subscription_id) return false;

  const { data: sub } = await admin
    .from('hosting_subscriptions')
    .select('id, service_id, user_id, plan_name, billing_cycle, amount')
    .eq('id', invoice.subscription_id)
    .maybeSingle();
  if (!sub?.service_id) return false;

  let order: Record<string, unknown> = {
    id: invoice.order_id || invoice.id,
    user_id: userId,
    plan_name: sub.plan_name,
    billing_cycle: sub.billing_cycle || 'monthly',
    term_months: 1,
    total: Number(invoice.total || sub.amount || 0),
  };
  if (invoice.order_id) {
    const { data: source } = await admin
      .from('hosting_orders')
      .select('id, user_id, org_id, plan_id, plan_name, billing_cycle, term_months, total')
      .eq('id', invoice.order_id)
      .maybeSingle();
    if (source) order = { ...order, ...source };
  } else if (sub.service_id) {
    const { data: service } = await admin
      .from('hosting_services')
      .select('order_id, billing_cycle, plan_name')
      .eq('id', sub.service_id)
      .maybeSingle();
    if (service?.order_id) {
      const { data: source } = await admin
        .from('hosting_orders')
        .select('id, user_id, org_id, plan_id, plan_name, billing_cycle, term_months, total')
        .eq('id', service.order_id)
        .maybeSingle();
      if (source) order = { ...order, ...source, total: Number(invoice.total || source.total || 0) };
    }
  }

  const extended = await extendPaidRenewal(admin, {
    order,
    serviceId: String(sub.service_id),
    paymentMethod: 'wallet_auto',
    transactionId: `wallet-${invoiceId}`,
  });
  return extended.success === true;
}

async function markInvoicePaid(
  admin: SupabaseClient,
  invoiceId: string,
  paymentMethod: string
): Promise<boolean> {
  const { data: paid } = await admin
    .from('hosting_invoices')
    .update({
      status: 'paid',
      payment_method: paymentMethod,
      paid_at: new Date().toISOString(),
    })
    .eq('id', invoiceId)
    .in('status', ['pending', 'draft', 'unpaid', 'overdue'])
    .select('id')
    .maybeSingle();
  return Boolean(paid?.id);
}

export async function collectPendingInvoice(
  admin: SupabaseClient,
  invoice: { id: string; user_id: string; total?: number | null; user_email?: string | null }
): Promise<CollectResult> {
  const invoiceId = String(invoice.id);
  const userId = String(invoice.user_id);
  const totalPaise = inrToPaise(invoice.total);
  if (!invoiceId || !userId || totalPaise <= 0) {
    return { invoiceId, collected: false, method: 'none' };
  }

  const { data: invoiceRow } = await admin
    .from('hosting_invoices')
    .select('id, subscription_id, user_id, order_id, status, payment_method')
    .eq('id', invoiceId)
    .maybeSingle();
  const invoiceStatus = String(invoiceRow?.status || '');
  if (invoiceStatus === 'paid') {
    return { invoiceId, collected: true, method: 'wallet' };
  }
  if (invoiceStatus && !['pending', 'draft', 'unpaid', 'overdue'].includes(invoiceStatus)) {
    return { invoiceId, collected: false, method: 'none' };
  }

  const isRenewal = Boolean(invoiceRow?.subscription_id);
  const balance = await walletBalancePaise(admin, userId);
  if (balance >= totalPaise) {
    const { debitWalletPaise, creditWalletPaise } = await import('@/lib/billing/atomicCommit');
    const debit = await debitWalletPaise(admin, userId, totalPaise);
    if (debit.ok) {
      if (isRenewal) {
        const extended = await extendInvoiceService(admin, invoiceId, userId);
        if (!extended) {
          await creditWalletPaise(admin, userId, totalPaise);
          return { invoiceId, collected: false, method: 'none' };
        }
      }
      const paid = await markInvoicePaid(admin, invoiceId, 'wallet_auto');
      if (!paid) {
        await creditWalletPaise(admin, userId, totalPaise);
        return { invoiceId, collected: false, method: 'none' };
      }
      await writeWalletLedger(admin, {
        userId,
        amountPaise: -totalPaise,
        balanceAfterPaise: debit.balanceAfter,
        type: 'usage_deduction',
        description: `Wallet collection for invoice ${invoiceId}`,
        referenceId: invoiceId,
      });
      return { invoiceId, collected: true, method: 'wallet' };
    }
  }

  const existing = await findOpenCollectionLink(admin, { invoiceId });
  if (existing?.short_url) {
    return { invoiceId, collected: false, method: 'payment_link', shortUrl: String(existing.short_url) };
  }

  const { data: settings } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
  const creds = resolveRazorpayCredentials(settings || null);
  if (!creds.enabled || !creds.keyId || !creds.keySecret) {
    return { invoiceId, collected: false, method: 'none' };
  }

  const site = String(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com').replace(/\/$/, '');
  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  const referenceId = invoiceId.replace(/-/g, '').slice(0, 40);
  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: Math.max(100, totalPaise),
      currency: 'INR',
      accept_partial: false,
      description: `VaultHost invoice ${invoiceId}`.slice(0, 200),
      reference_id: referenceId,
      reminder_enable: true,
      notify: { email: true, sms: false },
      customer: invoice.user_email ? { email: invoice.user_email } : undefined,
      callback_url: `${site}/portal/billing/`,
      callback_method: 'get',
      notes: {
        kind: isRenewal ? 'renewal' : 'usage',
        invoice_id: invoiceId,
        reference_id: referenceId,
      },
    }),
  });
  if (!res.ok) return { invoiceId, collected: false, method: 'none' };
  const json = (await res.json()) as { id?: string; short_url?: string };
  await admin
    .from('hosting_invoices')
    .update({
      payment_method: 'razorpay_auto_link',
      notes: json.short_url || null,
    })
    .eq('id', invoiceId);

  if (json.id) {
    let serviceId: string | null = null;
    if (invoiceRow?.subscription_id) {
      const { data: sub } = await admin
        .from('hosting_subscriptions')
        .select('service_id, user_id')
        .eq('id', invoiceRow.subscription_id)
        .maybeSingle();
      serviceId = sub?.service_id ? String(sub.service_id) : null;
    }
    await persistCollectionLink(admin, {
      userId: String(invoiceRow?.user_id || userId),
      invoiceId,
      orderId: invoiceRow?.order_id ? String(invoiceRow.order_id) : null,
      serviceId,
      reminderDay: 0,
      amountPaise: totalPaise,
      razorpayPaymentLinkId: json.id,
      shortUrl: json.short_url || null,
      referenceId,
      kind: isRenewal ? 'renewal' : 'usage',
    });
  }

  return { invoiceId, collected: false, method: 'payment_link', shortUrl: json.short_url || null };
}
