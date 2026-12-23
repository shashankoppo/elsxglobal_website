/**
 * Customer notices after staff onion fulfillment.
 * Reuses portal notifyUser + catalogued mail. Never generates hostnames.
 */

import { isOnionHostname, sanitizeRecordedHostname, type OnionInventoryStatus } from '@/lib/onion/inventory';

export type OnionNoticeKind =
  | 'hostname_recorded'
  | 'hostname_replaced'
  | 'status_failed'
  | 'status_disabled';

export type OnionCustomerNotice = {
  kind: OnionNoticeKind;
  title: string;
  message: string;
  href: string;
  severity: 'success' | 'warn' | 'error';
  hostname: string | null;
  mail: boolean;
};

export type OnionNoticeDelivery = {
  planned: boolean;
  portalRecorded: boolean;
  mailed: boolean;
  mail: 'sent' | 'unavailable' | 'failed' | 'skipped' | 'not_attempted';
  mailDetail: string | null;
};

export function onionPortalHref(requestId: string): string {
  return `/portal/cloud/onion/?id=${encodeURIComponent(requestId)}`;
}

export function planOnionCustomerNotice(input: {
  requestId: string;
  requestName: string;
  previousHostname: unknown;
  nextHostname: unknown;
  hostnameChanged: boolean;
  hostnameCleared: boolean;
  statusChanged: boolean;
  nextStatus: OnionInventoryStatus;
}): OnionCustomerNotice | null {
  const name = String(input.requestName || 'Onion hosting request').trim() || 'Onion hosting request';
  const href = onionPortalHref(input.requestId);
  const nextHost = sanitizeRecordedHostname(input.nextHostname);
  const hostnameValid = isOnionHostname(nextHost);
  const previousHost = sanitizeRecordedHostname(input.previousHostname);

  if (input.hostnameChanged && !input.hostnameCleared && hostnameValid && nextHost) {
    const replaced = Boolean(previousHost && isOnionHostname(previousHost));
    return {
      kind: replaced ? 'hostname_replaced' : 'hostname_recorded',
      title: replaced ? 'Onion hostname updated' : 'Onion hostname recorded',
      message: replaced
        ? `${name}: staff replaced the recorded hostname with ${nextHost}.`
        : `${name}: staff recorded ${nextHost} on this onion hosting request.`,
      href,
      severity: 'success',
      hostname: nextHost,
      mail: true,
    };
  }

  if (
    !input.hostnameChanged &&
    input.statusChanged &&
    (input.nextStatus === 'failed' || input.nextStatus === 'disabled')
  ) {
    const failed = input.nextStatus === 'failed';
    return {
      kind: failed ? 'status_failed' : 'status_disabled',
      title: failed ? 'Onion request failed' : 'Onion request disabled',
      message: failed
        ? `${name}: staff marked this onion hosting request failed.`
        : `${name}: staff marked this onion hosting request disabled.`,
      href,
      severity: failed ? 'error' : 'warn',
      hostname: hostnameValid ? nextHost : null,
      mail: true,
    };
  }

  return null;
}

export function classifyMailAttempt(result: {
  sent?: boolean;
  skipped?: boolean;
  error?: string;
}): Pick<OnionNoticeDelivery, 'mailed' | 'mail' | 'mailDetail'> {
  if (result.sent) {
    return { mailed: true, mail: 'sent', mailDetail: null };
  }
  const error = String(result.error || '').trim();
  if (/not configured|SMTP_HOST is empty|RESEND_API_KEY is empty|No mail transport/i.test(error)) {
    return { mailed: false, mail: 'unavailable', mailDetail: 'Mail transport is not configured on the app service.' };
  }
  if (result.skipped) {
    return { mailed: false, mail: 'skipped', mailDetail: error || 'Mail was skipped.' };
  }
  return { mailed: false, mail: 'failed', mailDetail: error || 'Mail could not be sent.' };
}

export function staffOnionNoticeCopy(delivery: OnionNoticeDelivery): string {
  if (!delivery.planned) {
    return 'Onion request updated. No hostname was generated.';
  }
  if (!delivery.portalRecorded) {
    return 'Onion request updated. The portal notification could not be recorded.';
  }
  if (delivery.mail === 'sent') {
    return 'Onion request updated. Customer notified in the portal and by email.';
  }
  if (delivery.mail === 'unavailable') {
    return 'Onion request updated. Customer notified in the portal. Mail unavailable.';
  }
  if (delivery.mail === 'skipped') {
    return 'Onion request updated. Customer notified in the portal. Mail was skipped.';
  }
  if (delivery.mail === 'failed') {
    return 'Onion request updated. Customer notified in the portal. Mail could not be sent.';
  }
  return 'Onion request updated. Customer notified in the portal.';
}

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
