/**
 * Shared payment / lifecycle communication.
 * Mail, in-app notices, the payment ledger, and the admin bus stay in one path
 * so checkout, renewals, wallet collect, and payment links cannot diverge.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { recordCapturedPayment } from '@/lib/billing/paymentLedger';

function liveAdmin(admin: SupabaseClient): boolean {
  return Boolean(admin?.auth?.admin);
}

async function customerEmail(admin: SupabaseClient, userId: string | null | undefined, fallback?: string | null): Promise<string | null> {
  if (fallback && String(fallback).includes('@')) return String(fallback);
  if (!userId || !liveAdmin(admin)) return null;
  try {
    const { data } = await admin.auth.admin.getUserById(String(userId));
    return data.user?.email || null;
  } catch {
    return null;
  }
}

export async function announcePaidCapture(
  admin: SupabaseClient,
  input: {
    userId?: string | null;
    email?: string | null;
    orderId?: string | null;
    invoiceId?: string | null;
    serviceId?: string | null;
    planName?: string | null;
    amountInr: number;
    gateway: string;
    transactionId?: string | null;
    href?: string | null;
    title?: string;
    message?: string;
    renewal?: boolean;
  },
): Promise<void> {
  const email = await customerEmail(admin, input.userId, input.email);
  await recordCapturedPayment(admin, {
    orderId: input.orderId,
    invoiceId: input.invoiceId,
    userId: input.userId,
    customerEmail: email,
    amountInr: input.amountInr,
    gateway: input.gateway,
    gatewayTransactionId: input.transactionId,
    notes: input.renewal ? 'Renewal or invoice collection' : 'Order payment captured',
  });

  try {
    const { publishBusEvent } = await import('@/lib/bus/eventBus');
    await publishBusEvent(admin, {
      channel: 'billing.order',
      eventType: 'billing.payment_received',
      modelId: 'sale.order',
      recordId: String(input.orderId || input.invoiceId || input.serviceId || ''),
      payload: {
        orderId: input.orderId || null,
        invoiceId: input.invoiceId || null,
        serviceId: input.serviceId || null,
        userId: input.userId || null,
        amount: input.amountInr,
        gateway: input.gateway,
      },
    });
  } catch {
    /* bus table is optional on older boots */
  }

  if (email && liveAdmin(admin)) {
    const { emitMailEvent, staffOpsInbox } = await import('@/lib/mail');
    const mailFailures: string[] = [];
    const recordMail = async (event: Parameters<typeof emitMailEvent>[0], payload: Parameters<typeof emitMailEvent>[1]) => {
      const result = await emitMailEvent(event, payload).catch((err) => ({ sent: false, error: err instanceof Error ? err.message : 'mail failed' }));
      if (!result.sent && result.error) mailFailures.push(`${event}:${result.error}`);
    };
    await recordMail('payment_received', {
      to: email,
      orderId: input.orderId || undefined,
      invoiceId: input.invoiceId || undefined,
      serviceId: input.serviceId || undefined,
      planName: input.planName || 'VaultHost plan',
      email,
    });
    if (input.invoiceId) {
      await recordMail('invoice_issued', {
        to: email,
        orderId: input.orderId || undefined,
        invoiceId: input.invoiceId,
        planName: input.planName || 'VaultHost plan',
      });
    }
    await recordMail('admin_payment_alert', {
      to: staffOpsInbox(),
      orderId: input.orderId || input.invoiceId || 'payment',
      planName: input.planName || 'VaultHost plan',
      email,
    });
    if (mailFailures.length) {
      console.warn('[lifecycleNotify] mail outbox failure recorded', { orderId: input.orderId, mailFailures });
    }
  }

  if (input.userId && liveAdmin(admin)) {
    const { notifyBillingEvent } = await import('@/lib/notifications');
    await notifyBillingEvent({
      userId: String(input.userId),
      title: input.title || 'Payment confirmed',
      message: input.message || `${input.planName || 'Your plan'} payment is recorded.`,
      href: input.href || '/portal/billing',
      relatedId: String(input.orderId || input.invoiceId || ''),
      severity: 'success',
    });
  }
}

export async function announceInvoiceOpened(
  admin: SupabaseClient,
  input: {
    userId?: string | null;
    email?: string | null;
    invoiceId: string;
    orderId?: string | null;
    planName?: string | null;
  },
): Promise<void> {
  if (!liveAdmin(admin)) return;
  const email = await customerEmail(admin, input.userId, input.email);
  if (email) {
    const { emitMailEvent } = await import('@/lib/mail');
    await emitMailEvent('invoice_issued', {
      to: email,
      orderId: input.orderId || undefined,
      invoiceId: input.invoiceId,
      planName: input.planName || 'VaultHost plan',
    }).catch(() => undefined);
  }
  if (input.userId) {
    const { notifyBillingEvent } = await import('@/lib/notifications');
    await notifyBillingEvent({
      userId: String(input.userId),
      title: 'Invoice issued',
      message: `${input.planName || 'A service'} has an invoice waiting in billing.`,
      href: '/portal/billing',
      relatedId: input.invoiceId,
    });
  }
}

export async function announceWalletTopup(
  admin: SupabaseClient,
  input: { userId: string; amountPaise: number; topupId: string; paymentId?: string | null },
): Promise<void> {
  const amountInr = Math.round(Number(input.amountPaise) || 0) / 100;
  const email = await customerEmail(admin, input.userId);
  await recordCapturedPayment(admin, {
    userId: input.userId,
    customerEmail: email,
    amountInr,
    gateway: 'razorpay',
    gatewayTransactionId: input.paymentId || input.topupId,
    notes: 'Wallet top-up',
    metadata: { topup_id: input.topupId },
  });
  if (email && liveAdmin(admin)) {
    const { emitMailEvent } = await import('@/lib/mail');
    await emitMailEvent('wallet_topup', {
      to: email,
      orderId: input.topupId,
      totalInr: amountInr.toFixed(2),
      email,
    }).catch(() => undefined);
  }
  if (!liveAdmin(admin)) return;
  const { notifyBillingEvent } = await import('@/lib/notifications');
  await notifyBillingEvent({
    userId: input.userId,
    title: 'Wallet credited',
    message: `₹${amountInr.toFixed(2)} was added to your wallet.`,
    href: '/portal/billing',
    relatedId: input.topupId,
    severity: 'success',
  });
}

export async function announcePaymentFailed(
  admin: SupabaseClient,
  input: { userId?: string | null; email?: string | null; orderId: string; planName?: string | null },
): Promise<void> {
  if (!liveAdmin(admin)) return;
  const email = await customerEmail(admin, input.userId, input.email);
  if (email) {
    const { emitMailEvent } = await import('@/lib/mail');
    await emitMailEvent('payment_failed', {
      to: email,
      orderId: input.orderId,
      planName: input.planName || 'VaultHost plan',
      email,
    }).catch(() => undefined);
  }
  if (input.userId) {
    const { notifyBillingEvent } = await import('@/lib/notifications');
    await notifyBillingEvent({
      userId: String(input.userId),
      title: 'Payment failed',
      message: `${input.planName || 'Your order'} was not paid. Open billing to retry.`,
      href: '/portal/billing',
      relatedId: input.orderId,
      severity: 'error',
    });
  }
}

export async function announceLifecycle(
  admin: SupabaseClient,
  input: {
    userId?: string | null;
    email?: string | null;
    event: 'refund_issued' | 'service_suspended' | 'service_restored' | 'payment_proof_received' | 'domain_registered';
    orderId?: string | null;
    serviceId?: string | null;
    planName?: string | null;
    hostname?: string | null;
    title: string;
    message: string;
    href: string;
  },
): Promise<void> {
  if (!liveAdmin(admin)) return;
  const email = await customerEmail(admin, input.userId, input.email);
  if (email) {
    const { emitMailEvent } = await import('@/lib/mail');
    await emitMailEvent(input.event, {
      to: email,
      orderId: input.orderId || undefined,
      serviceId: input.serviceId || undefined,
      planName: input.planName || undefined,
      hostname: input.hostname || undefined,
      email,
    }).catch(() => undefined);
  }
  if (input.userId) {
    const { notifyUser } = await import('@/lib/notifications');
    await notifyUser({
      userId: String(input.userId),
      type: input.event.startsWith('service_') ? 'system' : 'billing',
      title: input.title,
      message: input.message,
      href: input.href,
      relatedType: input.serviceId ? 'service' : 'order',
      relatedId: String(input.serviceId || input.orderId || ''),
      severity: input.event === 'service_suspended' ? 'warn' : 'info',
    });
  }
}

export async function restorePaidService(
  admin: SupabaseClient,
  serviceId: string,
): Promise<void> {
  const { data: service } = await admin
    .from('hosting_services')
    .select('id, status, user_id, plan_name')
    .eq('id', serviceId)
    .maybeSingle();
  if (!service?.id) return;
  if (['suspended', 'stopped'].includes(String(service.status || ''))) {
    await admin
      .from('hosting_services')
      .update({ status: 'active', updated_at: new Date().toISOString() })
      .eq('id', serviceId)
      .in('status', ['suspended', 'stopped']);
    await announceLifecycle(admin, {
      userId: service.user_id ? String(service.user_id) : null,
      event: 'service_restored',
      serviceId,
      planName: service.plan_name ? String(service.plan_name) : null,
      title: 'Service restored',
      message: `${service.plan_name || 'Your service'} is active again after payment.`,
      href: `/portal/service/${serviceId}`,
    });
  }
  await admin
    .from('hosting_subscriptions')
    .update({ status: 'active', updated_at: new Date().toISOString() })
    .eq('service_id', serviceId)
    .in('status', ['past_due', 'paused', 'expired']);
}
