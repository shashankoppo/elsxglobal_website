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

export type OnionMailStatus = 'sent' | 'unavailable' | 'failed' | 'skipped' | 'not_attempted';

export type OnionNoticeDelivery = {
  planned: boolean;
  portalRecorded: boolean;
  mailed: boolean;
  mail: OnionMailStatus;
  mailDetail: string | null;
};

export const ONION_NOTICE_KINDS: OnionNoticeKind[] = [
  'hostname_recorded',
  'hostname_replaced',
  'status_failed',
  'status_disabled',
];

export const ONION_MAIL_STATUSES: OnionMailStatus[] = [
  'sent',
  'unavailable',
  'failed',
  'skipped',
  'not_attempted',
];

export function isOnionNoticeKind(raw: unknown): raw is OnionNoticeKind {
  return ONION_NOTICE_KINDS.includes(String(raw || '') as OnionNoticeKind);
}

export function isOnionMailStatus(raw: unknown): raw is OnionMailStatus {
  return ONION_MAIL_STATUSES.includes(String(raw || '') as OnionMailStatus);
}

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

export function staffOnionMailStatusLabel(status: OnionMailStatus | null | undefined): string {
  if (status === 'sent') return 'Sent';
  if (status === 'unavailable') return 'Unavailable';
  if (status === 'failed') return 'Failed';
  if (status === 'skipped') return 'Skipped';
  if (status === 'not_attempted') return 'Not attempted';
  return 'Not recorded';
}

export function staffOnionResendCopy(delivery: Pick<OnionNoticeDelivery, 'mail' | 'mailDetail'>): string {
  if (delivery.mail === 'sent') {
    return 'Customer mail resent.';
  }
  if (delivery.mail === 'unavailable') {
    return 'Customer mail unavailable. Mail transport is not configured.';
  }
  if (delivery.mail === 'skipped') {
    return delivery.mailDetail || 'Customer mail was skipped.';
  }
  if (delivery.mail === 'failed') {
    return 'Customer mail could not be sent.';
  }
  return 'Customer mail was not attempted.';
}

export function onionNoticePersistPatch(
  notice: OnionCustomerNotice,
  delivery: OnionNoticeDelivery,
  at = new Date().toISOString(),
): Record<string, unknown> {
  return {
    last_customer_notice_kind: notice.kind,
    last_customer_notice_title: notice.title,
    last_customer_notice_message: notice.message,
    last_customer_notice_hostname: notice.hostname,
    last_customer_mail_status: delivery.mail,
    last_customer_mail_detail: delivery.mailDetail,
    last_customer_notice_at: at,
  };
}

export function onionMailStatusPersistPatch(
  delivery: Pick<OnionNoticeDelivery, 'mail' | 'mailDetail'>,
  at = new Date().toISOString(),
): Record<string, unknown> {
  return {
    last_customer_mail_status: delivery.mail,
    last_customer_mail_detail: delivery.mailDetail,
    last_customer_notice_at: at,
  };
}

export function classifyOutboxMailStatus(status: unknown, lastError: unknown): Pick<
  OnionNoticeDelivery,
  'mailed' | 'mail' | 'mailDetail'
> {
  const value = String(status || '').trim().toLowerCase();
  if (value === 'sent') {
    return { mailed: true, mail: 'sent', mailDetail: null };
  }
  return classifyMailAttempt({
    sent: false,
    skipped: value === 'skipped' || value === 'suppressed',
    error: String(lastError || ''),
  });
}

function noticeSeverity(kind: OnionNoticeKind): OnionCustomerNotice['severity'] {
  if (kind === 'status_failed') return 'error';
  if (kind === 'status_disabled') return 'warn';
  return 'success';
}

export function resolveOnionNoticeForResend(row: {
  id?: unknown;
  name?: unknown;
  onion_hostname?: unknown;
  status?: unknown;
  last_customer_notice_kind?: unknown;
  last_customer_notice_title?: unknown;
  last_customer_notice_message?: unknown;
  last_customer_notice_hostname?: unknown;
}): OnionCustomerNotice | null {
  const requestId = String(row.id || '');
  if (!requestId) return null;
  const storedKind = isOnionNoticeKind(row.last_customer_notice_kind) ? row.last_customer_notice_kind : null;
  const storedTitle = String(row.last_customer_notice_title || '').trim();
  const storedMessage = String(row.last_customer_notice_message || '').trim();
  const storedHostname = sanitizeRecordedHostname(row.last_customer_notice_hostname);
  if (storedKind && storedTitle && storedMessage) {
    return {
      kind: storedKind,
      title: storedTitle,
      message: storedMessage,
      href: onionPortalHref(requestId),
      severity: noticeSeverity(storedKind),
      hostname: isOnionHostname(storedHostname) ? storedHostname : null,
      mail: true,
    };
  }

  const requestName = String(row.name || 'Onion hosting request');
  const status = String(row.status || '');
  if (status === 'failed' || status === 'disabled') {
    return planOnionCustomerNotice({
      requestId,
      requestName,
      previousHostname: row.onion_hostname,
      nextHostname: row.onion_hostname,
      hostnameChanged: false,
      hostnameCleared: false,
      statusChanged: true,
      nextStatus: status,
    });
  }

  return planOnionCustomerNotice({
    requestId,
    requestName,
    previousHostname: null,
    nextHostname: row.onion_hostname,
    hostnameChanged: true,
    hostnameCleared: false,
    statusChanged: false,
    nextStatus: status === 'active' ? 'active' : 'provisioning',
  });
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
