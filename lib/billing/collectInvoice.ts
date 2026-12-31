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
  method: 'wallet' | 'wallet_partial' | 'payment_link' | 'none';
  shortUrl?: string | null;
  walletAppliedPaise?: number;
  remainderPaise?: number;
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
    if (source) order = { ...order, ...source, total: Number(invoice.total || source.total || 0) };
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
    settleInvoiceId: invoiceId,
  });
  return extended.success === true;
}

async function markInvoicePaid(
  admin: SupabaseClient,
  invoiceId: string,
  paymentMethod: string
): Promise<boolean> {
  const { data: updated } = await admin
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
  if (updated?.id) {
    const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
    await writeTaxRecordForInvoice(admin, invoiceId).catch(() => false);
    return true;
  }
  const { data: existing } = await admin
    .from('hosting_invoices')
    .select('id, status')
    .eq('id', invoiceId)
    .maybeSingle();
  const alreadyPaid = String(existing?.status || '') === 'paid';
  if (alreadyPaid) {
    const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
    await writeTaxRecordForInvoice(admin, invoiceId).catch(() => false);
  }
  return alreadyPaid;
}

async function announceCollectedInvoice(
  admin: SupabaseClient,
  invoiceId: string,
  userId: string,
  gateway: string,
): Promise<void> {
  const { data: invoice } = await admin
    .from('hosting_invoices')
    .select('id, user_id, order_id, subscription_id, total, invoice_number')
    .eq('id', invoiceId)
    .maybeSingle();
  let serviceId: string | null = null;
  let planName: string | null = invoice?.invoice_number ? String(invoice.invoice_number) : null;
  if (invoice?.subscription_id) {
    const { data: sub } = await admin
      .from('hosting_subscriptions')
      .select('service_id, plan_name')
      .eq('id', invoice.subscription_id)
      .maybeSingle();
    serviceId = sub?.service_id ? String(sub.service_id) : null;
    if (sub?.plan_name) planName = String(sub.plan_name);
  }
  const { announcePaidCapture, restorePaidService } = await import('@/lib/billing/lifecycleNotify');
  if (serviceId) await restorePaidService(admin, serviceId);
  await announcePaidCapture(admin, {
    userId,
    orderId: invoice?.order_id ? String(invoice.order_id) : null,
    invoiceId,
    serviceId,
    planName,
    amountInr: Number(invoice?.total || 0),
    gateway,
    transactionId: `${gateway}-${invoiceId}`,
    href: serviceId ? `/portal/service/${serviceId}` : '/portal/billing',
    title: 'Invoice paid',
    message: `${planName || 'Your invoice'} is paid.`,
    renewal: Boolean(invoice?.subscription_id),
  });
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

  let invoiceRow: Record<string, unknown> | null = null;
  const withWallet = await admin
    .from('hosting_invoices')
    .select('id, subscription_id, user_id, order_id, status, payment_method, wallet_applied_paise')
    .eq('id', invoiceId)
    .maybeSingle();
  if (!withWallet.error && withWallet.data) {
    invoiceRow = withWallet.data as Record<string, unknown>;
  } else {
    const fallback = await admin
      .from('hosting_invoices')
      .select('id, subscription_id, user_id, order_id, status, payment_method')
      .eq('id', invoiceId)
      .maybeSingle();
    invoiceRow = (fallback.data as Record<string, unknown> | null) || null;
  }
  const invoiceStatus = String(invoiceRow?.status || '');
  if (invoiceStatus === 'paid') {
    if (invoiceRow?.subscription_id) {
      const extended = await extendInvoiceService(admin, invoiceId, userId);
      if (!extended) return { invoiceId, collected: false, method: 'none' };
    }
    await announceCollectedInvoice(admin, invoiceId, userId, 'wallet_auto');
    return { invoiceId, collected: true, method: 'wallet' };
  }
  if (invoiceStatus && !['pending', 'draft', 'unpaid', 'overdue'].includes(invoiceStatus)) {
    return { invoiceId, collected: false, method: 'none' };
  }

  const isRenewal = Boolean(invoiceRow?.subscription_id);
  const walletApplied = Math.max(0, Math.round(Number(invoiceRow?.wallet_applied_paise || 0)));
  const duePaise = Math.max(0, totalPaise - walletApplied);
  if (duePaise <= 0) {
    if (isRenewal) {
      const extended = await extendInvoiceService(admin, invoiceId, userId);
      if (!extended) return { invoiceId, collected: false, method: 'none', walletAppliedPaise: walletApplied };
    }
    const paid = await markInvoicePaid(admin, invoiceId, 'wallet_auto');
    if (paid) await announceCollectedInvoice(admin, invoiceId, userId, 'wallet_auto');
    return { invoiceId, collected: paid, method: paid ? 'wallet' : 'none', walletAppliedPaise: walletApplied };
  }

  const { debitWalletPaise, creditWalletPaise } = await import('@/lib/billing/atomicCommit');
  const balance = await walletBalancePaise(admin, userId);

  async function finishWalletCollection(debitPaise: number, nextApplied: number): Promise<CollectResult | null> {
    const debit = await debitWalletPaise(admin, userId, debitPaise);
    if (!debit.ok) return null;
    if (nextApplied >= totalPaise && isRenewal) {
      const extended = await extendInvoiceService(admin, invoiceId, userId);
      if (!extended) {
        await creditWalletPaise(admin, userId, debitPaise);
        return { invoiceId, collected: false, method: 'none' };
      }
    }
    if (nextApplied >= totalPaise) {
      const paid = await markInvoicePaid(admin, invoiceId, 'wallet_auto');
      if (!paid) {
        await creditWalletPaise(admin, userId, debitPaise);
        return { invoiceId, collected: false, method: 'none' };
      }
    } else {
      await admin
        .from('hosting_invoices')
        .update({ wallet_applied_paise: nextApplied, payment_method: 'wallet_partial' })
        .eq('id', invoiceId);
    }
    await writeWalletLedger(admin, {
      userId,
      amountPaise: -debitPaise,
      balanceAfterPaise: debit.balanceAfter,
      type: 'usage_deduction',
      description: `Wallet collection for invoice ${invoiceId}`,
      referenceId: invoiceId,
    });
    if (nextApplied >= totalPaise) {
      await announceCollectedInvoice(admin, invoiceId, userId, 'wallet_auto');
      return { invoiceId, collected: true, method: 'wallet', walletAppliedPaise: nextApplied, remainderPaise: 0 };
    }
    return {
      invoiceId,
      collected: false,
      method: 'wallet_partial',
      walletAppliedPaise: nextApplied,
      remainderPaise: totalPaise - nextApplied,
    };
  }

  if (balance >= duePaise) {
    const finished = await finishWalletCollection(duePaise, walletApplied + duePaise);
    if (finished?.collected) {
      const open = await findOpenCollectionLink(admin, { invoiceId });
      if (open?.razorpay_payment_link_id) {
        const { data: settings } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
        const creds = resolveRazorpayCredentials(settings || null);
        if (creds.keyId && creds.keySecret) {
          const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
          const cancelled = await fetch(
            `https://api.razorpay.com/v1/payment_links/${String(open.razorpay_payment_link_id)}/cancel`,
            { method: 'POST', headers: { Authorization: `Basic ${auth}` } }
          );
          if (cancelled.ok && open.id) {
            await admin.from('renewal_payment_links').update({ status: 'cancelled' }).eq('id', open.id);
          }
        }
      }
      return finished;
    }
    if (finished) return finished;
  }

  let appliedNow = walletApplied;
  let remainderPaise = duePaise;
  let partialResult: CollectResult | null = null;
  if (balance > 0 && balance < duePaise) {
    partialResult = await finishWalletCollection(balance, walletApplied + balance);
    if (partialResult?.method === 'wallet_partial') {
      appliedNow = Number(partialResult.walletAppliedPaise || walletApplied + balance);
      remainderPaise = Math.max(0, totalPaise - appliedNow);
    } else if (partialResult) {
      return partialResult;
    }
  }

  const { data: settings } = await admin.from('payment_settings').select('*').eq('id', 1).maybeSingle();
  const creds = resolveRazorpayCredentials(settings || null);

  const existing = await findOpenCollectionLink(admin, { invoiceId });
  const existingAmount = Math.round(Number(existing?.amount_paise || 0));
  if (existing?.short_url && existingAmount === remainderPaise) {
    return {
      invoiceId,
      collected: false,
      method: partialResult ? 'wallet_partial' : 'payment_link',
      shortUrl: String(existing.short_url),
      walletAppliedPaise: appliedNow,
      remainderPaise,
    };
  }
  if (existing?.razorpay_payment_link_id && creds.keyId && creds.keySecret) {
    const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    const cancelled = await fetch(
      `https://api.razorpay.com/v1/payment_links/${String(existing.razorpay_payment_link_id)}/cancel`,
      { method: 'POST', headers: { Authorization: `Basic ${auth}` } }
    );
    if (cancelled.ok && existing.id) {
      await admin.from('renewal_payment_links').update({ status: 'cancelled' }).eq('id', existing.id);
    } else if (existing.short_url) {
      return {
        invoiceId,
        collected: false,
        method: 'payment_link',
        shortUrl: String(existing.short_url),
        walletAppliedPaise: appliedNow,
        remainderPaise: existingAmount || remainderPaise,
      };
    }
  }

  if (!creds.enabled || !creds.keyId || !creds.keySecret) {
    return {
      invoiceId,
      collected: false,
      method: partialResult ? 'wallet_partial' : 'none',
      walletAppliedPaise: appliedNow,
      remainderPaise,
    };
  }

  const site = String(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.elsxglobal.com').replace(/\/$/, '');
  const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
  const referenceId = `${invoiceId.replace(/-/g, '').slice(0, 32)}${remainderPaise}`.slice(0, 40);
  if (remainderPaise > 0 && remainderPaise < 100) {
    return {
      invoiceId,
      collected: false,
      method: partialResult ? 'wallet_partial' : 'none',
      walletAppliedPaise: appliedNow,
      remainderPaise,
    };
  }

  const res = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: remainderPaise,
      currency: 'INR',
      accept_partial: false,
      description: `VaultHost invoice ${invoiceId}`.slice(0, 200),
      reference_id: referenceId,
      reminder_enable: true,
      notify: { email: true, sms: false },
      customer: invoice.user_email ? { email: invoice.user_email } : undefined,
      callback_url: `${site}/portal/billing/return?payment=returned&invoice=${encodeURIComponent(invoiceId)}`,
      callback_method: 'get',
      notes: {
        kind: isRenewal ? 'renewal' : 'usage',
        invoice_id: invoiceId,
        reference_id: referenceId,
        wallet_applied_paise: String(appliedNow),
      },
    }),
  });
  if (!res.ok) {
    return {
      invoiceId,
      collected: false,
      method: partialResult ? 'wallet_partial' : 'none',
      walletAppliedPaise: appliedNow,
      remainderPaise,
    };
  }
  const json = (await res.json()) as { id?: string; short_url?: string };
  await admin
    .from('hosting_invoices')
    .update({
      payment_method: appliedNow > 0 ? 'wallet_partial' : 'razorpay_auto_link',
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
      amountPaise: remainderPaise,
      razorpayPaymentLinkId: json.id,
      shortUrl: json.short_url || null,
      referenceId,
      kind: isRenewal ? 'renewal' : 'usage',
    });
  }

  return {
    invoiceId,
    collected: false,
    method: partialResult ? 'wallet_partial' : 'payment_link',
    shortUrl: json.short_url || null,
    walletAppliedPaise: appliedNow,
    remainderPaise,
  };
}
