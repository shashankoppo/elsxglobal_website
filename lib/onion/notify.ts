/**
 * Server onion notices after staff fulfillment.
 * Reuses portal notifyUser + catalogued mail. Never generates hostnames.
 * Client desks import labels from notify-shared.ts.
 */

import {
  classifyMailAttempt,
  planOnionCustomerNotice,
  type OnionCustomerNotice,
  type OnionNoticeDelivery,
} from '@/lib/onion/notify-shared';
import type { OnionInventoryStatus } from '@/lib/onion/inventory-shared';

export * from '@/lib/onion/notify-shared';

export async function notifyAfterStaffOnionWrite(input: {
  userId: string;
  to?: string | null;
  requestId: string;
  requestName: string;
  previousHostname: unknown;
  nextHostname: unknown;
  hostnameChanged: boolean;
  hostnameCleared: boolean;
  statusChanged: boolean;
  nextStatus: OnionInventoryStatus;
}): Promise<OnionNoticeDelivery> {
  const notice = planOnionCustomerNotice(input);
  if (!notice) {
    return {
      planned: false,
      portalRecorded: false,
      mailed: false,
      mail: 'not_attempted',
      mailDetail: null,
    };
  }
  return deliverOnionCustomerNotice({
    userId: input.userId,
    to: input.to,
    requestId: input.requestId,
    requestName: input.requestName,
    notice,
  });
}

/**
 * Write the portal notice, then attempt mail. SMTP gaps stay visible to staff.
 */
export async function deliverOnionCustomerNotice(input: {
  userId: string;
  to?: string | null;
  requestId: string;
  requestName: string;
  notice: OnionCustomerNotice;
}): Promise<OnionNoticeDelivery> {
  const empty: OnionNoticeDelivery = {
    planned: true,
    portalRecorded: false,
    mailed: false,
    mail: 'not_attempted',
    mailDetail: null,
  };
  if (!input.userId) return empty;

  const { notifyUser } = await import('@/lib/notifications');
  const portal = await notifyUser({
    userId: input.userId,
    type: 'system',
    title: input.notice.title,
    message: input.notice.message,
    severity: input.notice.severity,
    href: input.notice.href,
    relatedType: 'onion',
    relatedId: input.requestId,
  });

  const delivery: OnionNoticeDelivery = {
    planned: true,
    portalRecorded: Boolean(portal.notificationId),
    mailed: false,
    mail: 'not_attempted',
    mailDetail: null,
  };

  if (!input.notice.mail) return delivery;

  const to = String(input.to || '').trim();
  if (!to.includes('@')) {
    delivery.mail = 'skipped';
    delivery.mailDetail = 'Customer email is unavailable.';
    return delivery;
  }

  const { emitMailEvent } = await import('@/lib/mail');
  const mail = await emitMailEvent('onion_request_update', {
    to,
    serviceId: input.requestId,
    planName: input.requestName,
    subject: input.notice.title,
    message: input.notice.message,
    hostname: input.notice.hostname || undefined,
    href: input.notice.href,
  });
  const classified = classifyMailAttempt(mail);
  delivery.mailed = classified.mailed;
  delivery.mail = classified.mail;
  delivery.mailDetail = classified.mailDetail;
  return delivery;
}

/**
 * Mail-only retry of the last customer notice. Does not write another portal notification.
 * SMTP gaps stay unavailable — never report a sent state without a real send.
 */
export async function resendOnionCustomerMail(input: {
  to?: string | null;
  requestId: string;
  requestName: string;
  notice: OnionCustomerNotice;
}): Promise<OnionNoticeDelivery> {
  const delivery: OnionNoticeDelivery = {
    planned: true,
    portalRecorded: false,
    mailed: false,
    mail: 'not_attempted',
    mailDetail: null,
  };

  const to = String(input.to || '').trim();
  if (!to.includes('@')) {
    delivery.mail = 'skipped';
    delivery.mailDetail = 'Customer email is unavailable.';
    return delivery;
  }

  const { emitMailEvent } = await import('@/lib/mail');
  const mail = await emitMailEvent('onion_request_update', {
    to,
    serviceId: input.requestId,
    planName: input.requestName,
    subject: input.notice.title,
    message: input.notice.message,
    hostname: input.notice.hostname || undefined,
    href: input.notice.href,
  });
  const classified = classifyMailAttempt(mail);
  delivery.mailed = classified.mailed;
  delivery.mail = classified.mail;
  delivery.mailDetail = classified.mailDetail;
  return delivery;
}
