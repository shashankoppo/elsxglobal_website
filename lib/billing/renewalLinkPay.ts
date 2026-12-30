/**
 * Match Razorpay payment-link captures to renewal_payment_links and extend
 * the paid server period. Amount mismatches fail closed.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { amountsMatch, razorpayPaidPaise } from '@/lib/billing/paymentAmount';
import { extendPaidRenewal } from '@/lib/billing/subscriptionLifecycle';

export type PaymentLinkMatchInput = {
  paymentLinkId?: string | null;
  paymentId?: string | null;
  razorpayOrderId?: string | null;
  referenceId?: string | null;
  notes?: Record<string, unknown> | null;
  paidPaise: number;
};

function noteString(notes: Record<string, unknown> | null | undefined, key: string): string {
  const value = notes?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

export async function findRenewalPaymentLink(
  admin: SupabaseClient,
  input: PaymentLinkMatchInput
): Promise<Record<string, unknown> | null> {
  const candidates = [
    input.paymentLinkId,
    noteString(input.notes, 'renewal_payment_link_id'),
    noteString(input.notes, 'payment_link_id'),
  ].filter((v): v is string => Boolean(v && String(v).trim()));

  for (const id of candidates) {
    const { data } = await admin
      .from('renewal_payment_links')
      .select('*')
      .eq('razorpay_payment_link_id', id)
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }

  const reference =
    String(input.referenceId || '').trim() ||
    noteString(input.notes, 'reference_id') ||
    noteString(input.notes, 'renewal_reference_id');
  if (reference) {
    const { data } = await admin
      .from('renewal_payment_links')
      .select('*')
      .eq('reference_id', reference)
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }

  if (input.razorpayOrderId) {
    const { data } = await admin
      .from('renewal_payment_links')
      .select('*')
      .eq('razorpay_order_id', input.razorpayOrderId)
      .maybeSingle();
    if (data) return data as Record<string, unknown>;
  }

  const orderRef = noteString(input.notes, 'order_id');
  if (orderRef) {
    const { data: orderLink } = await admin
      .from('renewal_payment_links')
      .select('*')
      .eq('order_id', orderRef)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (orderLink) return orderLink as Record<string, unknown>;
  }

  const invoiceRef =
    String(input.referenceId || '').trim() ||
    noteString(input.notes, 'invoice_id') ||
    noteString(input.notes, 'reference_id');
  if (invoiceRef) {
    const { data: invoice } = await admin
      .from('hosting_invoices')
      .select('id, subscription_id, user_id, total, status, wallet_applied_paise')
      .eq('id', invoiceRef)
      .maybeSingle();
    if (invoice?.id) {
      let serviceId: string | null = null;
      if (invoice.subscription_id) {
        const { data: sub } = await admin
          .from('hosting_subscriptions')
          .select('service_id')
          .eq('id', invoice.subscription_id)
          .maybeSingle();
        serviceId = sub?.service_id ? String(sub.service_id) : null;
      }
      const { inrToPaise } = await import('@/lib/billing/paymentAmount');
      const applied = Math.max(0, Math.round(Number(invoice.wallet_applied_paise || 0)));
      return {
        id: invoice.id,
        invoice_id: invoice.id,
        service_id: serviceId,
        user_id: invoice.user_id,
        amount_paise: Math.max(0, inrToPaise(invoice.total) - applied),
        status: invoice.status === 'paid' ? 'paid' : 'created',
        razorpay_payment_link_id: input.paymentLinkId || null,
      };
    }
  }

  return null;
}

export async function fulfillRenewalPaymentLink(
  admin: SupabaseClient,
  input: PaymentLinkMatchInput
): Promise<{ handled: boolean; success: boolean; error?: string; status?: number }> {
  const link = await findRenewalPaymentLink(admin, input);
  if (!link) return { handled: false, success: false };

  const expected = Math.round(Number(link.amount_paise || 0));
  if (!amountsMatch(input.paidPaise, expected)) {
    return { handled: true, success: false, error: 'Amount mismatch', status: 409 };
  }

  if (String(link.status) === 'paid') {
    const { announcePaidCapture, restorePaidService } = await import('@/lib/billing/lifecycleNotify');
    if (link.service_id) await restorePaidService(admin, String(link.service_id));
    await announcePaidCapture(admin, {
      userId: link.user_id ? String(link.user_id) : null,
      orderId: link.order_id ? String(link.order_id) : null,
      invoiceId: link.invoice_id ? String(link.invoice_id) : null,
      serviceId: link.service_id ? String(link.service_id) : null,
      amountInr: expected / 100,
      gateway: 'razorpay_payment_link',
      transactionId: String(input.paymentId || link.razorpay_payment_link_id || ''),
      href: link.service_id ? `/portal/service/${link.service_id}` : '/portal/billing',
      renewal: true,
    }).catch(() => undefined);
    return { handled: true, success: true };
  }

  const serviceId = String(link.service_id || '');
  const kind = String(link.kind || '');
  const orderId = String(link.order_id || noteString(input.notes, 'order_id') || '');

  if (!serviceId && orderId && (kind === 'failed_payment_retry' || noteString(input.notes, 'kind') === 'failed_payment_retry')) {
    const { fulfillOrder } = await import('@/lib/billing/orderFulfillment');
    const fulfilled = await fulfillOrder(orderId, 'razorpay_payment_link', String(input.paymentId || link.razorpay_payment_link_id || ''));
    if (!fulfilled.success) {
      return { handled: true, success: false, error: fulfilled.error || 'Order fulfillment failed', status: 503 };
    }
    if (link.id) {
      await admin
        .from('renewal_payment_links')
        .update({
          status: 'paid',
          razorpay_payment_id: input.paymentId || null,
          razorpay_order_id: input.razorpayOrderId || null,
        })
        .eq('id', link.id);
    }
    return { handled: true, success: true };
  }

  if (!serviceId && link.invoice_id) {
    await admin
      .from('hosting_invoices')
      .update({
        status: 'paid',
        payment_method: 'razorpay_payment_link',
        paid_at: new Date().toISOString(),
        transaction_id: input.paymentId || null,
      })
      .eq('id', link.invoice_id)
      .in('status', ['pending', 'draft', 'unpaid', 'overdue']);
    const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
    await writeTaxRecordForInvoice(admin, String(link.invoice_id)).catch(() => false);
    if (link.id) {
      await admin
        .from('renewal_payment_links')
        .update({
          status: 'paid',
          razorpay_payment_id: input.paymentId || null,
          razorpay_order_id: input.razorpayOrderId || null,
        })
        .eq('id', link.id);
    }
    const { announcePaidCapture } = await import('@/lib/billing/lifecycleNotify');
    await announcePaidCapture(admin, {
      userId: link.user_id ? String(link.user_id) : null,
      orderId: orderId || null,
      invoiceId: link.invoice_id ? String(link.invoice_id) : null,
      amountInr: expected / 100,
      gateway: 'razorpay_payment_link',
      transactionId: String(input.paymentId || link.razorpay_payment_link_id || ''),
      href: '/portal/billing',
      title: 'Invoice paid',
      message: 'Your invoice payment was received.',
    });
    return { handled: true, success: true };
  }

  if (!serviceId) {
    return { handled: true, success: false, error: 'Renewal link is missing a service', status: 409 };
  }

  const { data: service } = await admin
    .from('hosting_services')
    .select('id, user_id, org_id, plan_name, billing_cycle, order_id')
    .eq('id', serviceId)
    .maybeSingle();
  if (!service) {
    return { handled: true, success: false, error: 'Renewal server was not found', status: 404 };
  }

  let sourceOrder: Record<string, unknown> = {
    id: service.order_id || link.invoice_id || serviceId,
    user_id: service.user_id || link.user_id,
    org_id: service.org_id || null,
    plan_name: service.plan_name,
    billing_cycle: service.billing_cycle || 'monthly',
    term_months: 1,
    total: expected / 100,
  };
  if (service.order_id) {
    const { data: order } = await admin
      .from('hosting_orders')
      .select('id, user_id, org_id, plan_id, plan_name, billing_cycle, term_months, total, notes')
      .eq('id', service.order_id)
      .maybeSingle();
    if (order) sourceOrder = { ...sourceOrder, ...order, total: expected / 100 };
  }

  const extended = await extendPaidRenewal(admin, {
    order: sourceOrder,
    serviceId,
    paymentMethod: 'razorpay_payment_link',
    transactionId: String(input.paymentId || link.razorpay_payment_link_id || ''),
    settleInvoiceId: link.invoice_id ? String(link.invoice_id) : null,
  });
  if (!extended.success) {
    return { handled: true, success: false, error: extended.error || 'Renewal extend failed', status: 503 };
  }

  if (link.razorpay_payment_link_id || link.service_id) {
    const patch = {
      status: 'paid',
      razorpay_payment_id: input.paymentId || null,
      razorpay_order_id: input.razorpayOrderId || null,
    };
    if (link.id && link.razorpay_payment_link_id) {
      await admin.from('renewal_payment_links').update(patch).eq('id', link.id);
    } else if (link.invoice_id) {
      await admin.from('renewal_payment_links').update(patch).eq('invoice_id', link.invoice_id);
    }
  }

  if (link.invoice_id) {
    await admin
      .from('hosting_invoices')
      .update({
        status: 'paid',
        payment_method: 'razorpay_payment_link',
        paid_at: new Date().toISOString(),
        transaction_id: input.paymentId || null,
      })
      .eq('id', link.invoice_id)
      .in('status', ['pending', 'draft', 'unpaid', 'overdue']);
    const { writeTaxRecordForInvoice } = await import('@/lib/billing/taxRecords');
    await writeTaxRecordForInvoice(admin, String(link.invoice_id)).catch(() => false);
  }

  const { announcePaidCapture, restorePaidService } = await import('@/lib/billing/lifecycleNotify');
  await restorePaidService(admin, serviceId);
  await announcePaidCapture(admin, {
    userId: service.user_id ? String(service.user_id) : (link.user_id ? String(link.user_id) : null),
    orderId: service.order_id ? String(service.order_id) : null,
    invoiceId: link.invoice_id ? String(link.invoice_id) : null,
    serviceId,
    planName: service.plan_name ? String(service.plan_name) : null,
    amountInr: expected / 100,
    gateway: 'razorpay_payment_link',
    transactionId: String(input.paymentId || link.razorpay_payment_link_id || ''),
    href: `/portal/service/${serviceId}`,
    title: 'Renewal paid',
    message: `${service.plan_name || 'Your plan'} was renewed.`,
    renewal: true,
  });

  return { handled: true, success: true };
}

export function paidPaiseFromRazorpayPayload(payment: { amount?: unknown } | null | undefined): number {
  return razorpayPaidPaise(payment);
}
