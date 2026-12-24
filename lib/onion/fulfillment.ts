/**
 * Staff onion fulfillment helpers.
 * Hostnames are recorded by staff after they provision the customer's mapping.
 * This module never generates .onion addresses or talks to Tor.
 */

import {
  ONION_STATUSES,
  inventoryStatus,
  inventoryStatusLabel,
  isOnionHostname,
  isUuid,
  sanitizeRecordedHostname,
  type OnionInventoryStatus,
} from '@/lib/onion/inventory-shared';
import {
  classifyOutboxMailStatus,
  isOnionMailStatus,
  isOnionNoticeKind,
  resolveOnionNoticeForResend,
  type OnionMailStatus,
  type OnionNoticeKind,
} from '@/lib/onion/notify-shared';

export const ONION_ADMIN_SELECT_CORE =
  'id, user_id, name, onion_hostname, target_service_id, status, provider, created_at, updated_at';

export const ONION_ADMIN_SELECT =
  `${ONION_ADMIN_SELECT_CORE}, last_customer_notice_kind, last_customer_notice_title, last_customer_notice_message, last_customer_notice_hostname, last_customer_mail_status, last_customer_mail_detail, last_customer_notice_at`;

export type AdminOnionRequest = {
  id: string;
  userId: string;
  ownerEmail: string;
  name: string;
  onionHostname: string | null;
  hostnameRecorded: boolean;
  targetServiceId: string | null;
  status: OnionInventoryStatus;
  statusLabel: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  lastNoticeKind: OnionNoticeKind | null;
  lastNoticeTitle: string | null;
  lastMailStatus: OnionMailStatus | null;
  lastMailDetail: string | null;
  lastNoticeAt: string | null;
  canResendMail: boolean;
};

const CONSOLE_STATUS_ALIASES: Record<string, OnionInventoryStatus> = {
  suspended: 'disabled',
  paused: 'disabled',
  stopped: 'disabled',
  running: 'active',
  ready: 'active',
};

export function isLegalOnionStatus(raw: unknown): raw is OnionInventoryStatus {
  return ONION_STATUSES.includes(String(raw || '').trim().toLowerCase() as OnionInventoryStatus);
}

export function normalizeStaffOnionStatus(raw: unknown): OnionInventoryStatus | null {
  const value = String(raw || '')
    .trim()
    .toLowerCase();
  if (!value) return null;
  if (isLegalOnionStatus(value)) return value;
  return CONSOLE_STATUS_ALIASES[value] || null;
}

export function parseStaffRecordedHostname(raw: unknown): { hostname: string } | { error: string } {
  if (raw === undefined || raw === null) {
    return { error: 'Enter the .onion hostname that was provisioned for this request.' };
  }
  const host = sanitizeRecordedHostname(raw);
  if (!host) {
    return { error: 'Enter the .onion hostname that was provisioned for this request.' };
  }
  if (!isOnionHostname(host)) {
    return { error: 'Hostname must be a v2 or v3 .onion label recorded after staff fulfillment.' };
  }
  return { hostname: host };
}

export function planStaffOnionUpdate(input: {
  currentStatus: unknown;
  currentHostname: unknown;
  nextStatus?: unknown;
  nextHostname?: unknown;
  clearHostname?: unknown;
}):
  | {
      ok: true;
      status: OnionInventoryStatus;
      onionHostname: string | null;
      hostnameChanged: boolean;
      hostnameCleared: boolean;
      statusChanged: boolean;
    }
  | { ok: false; error: string } {
  const clearing = input.clearHostname === true || input.clearHostname === 'true';
  const hostnameProvided = !clearing && input.nextHostname !== undefined;
  const statusProvided = input.nextStatus !== undefined && String(input.nextStatus || '').trim() !== '';
  if (!hostnameProvided && !statusProvided && !clearing) {
    return { ok: false, error: 'Provide a recorded .onion hostname or a legal status.' };
  }

  let onionHostname = sanitizeRecordedHostname(input.currentHostname);
  if (clearing) {
    onionHostname = null;
  } else if (hostnameProvided) {
    const parsed = parseStaffRecordedHostname(input.nextHostname);
    if ('error' in parsed) return { ok: false, error: parsed.error };
    onionHostname = parsed.hostname;
  }

  let status = inventoryStatus(input.currentStatus);
  if (statusProvided) {
    const next = normalizeStaffOnionStatus(input.nextStatus);
    if (!next) {
      return {
        ok: false,
        error: 'Status must be pending_manual, provisioning, active, failed, or disabled.',
      };
    }
    status = next;
  }

  if (clearing && status === 'active' && !statusProvided) {
    status = 'pending_manual';
  }

  if (status === 'active' && !isOnionHostname(onionHostname)) {
    return { ok: false, error: 'Record a valid .onion hostname before marking this request active.' };
  }

  const currentHostname = sanitizeRecordedHostname(input.currentHostname);
  const currentStatus = inventoryStatus(input.currentStatus);
  const hostnameCleared = clearing && Boolean(currentHostname);
  return {
    ok: true,
    status,
    onionHostname,
    hostnameChanged: (hostnameProvided || clearing) && onionHostname !== currentHostname,
    hostnameCleared,
    statusChanged: status !== currentStatus,
  };
}

export function mapAdminOnionRequest(
  row: Record<string, unknown>,
  ownerEmail = '',
): AdminOnionRequest {
  const hostname = sanitizeRecordedHostname(row.onion_hostname);
  const hostnameValid = isOnionHostname(hostname);
  const target = row.target_service_id ? String(row.target_service_id) : '';
  const status = inventoryStatus(row.status);
  const lastNoticeKind = isOnionNoticeKind(row.last_customer_notice_kind)
    ? row.last_customer_notice_kind
    : null;
  const lastMailStatus = isOnionMailStatus(row.last_customer_mail_status)
    ? row.last_customer_mail_status
    : null;
  const lastNoticeTitle = String(row.last_customer_notice_title || '').trim() || null;
  const mapped: AdminOnionRequest = {
    id: String(row.id || ''),
    userId: String(row.user_id || ''),
    ownerEmail: ownerEmail || '',
    name: String(row.name || ''),
    onionHostname: hostnameValid ? hostname : null,
    hostnameRecorded: hostnameValid,
    targetServiceId: target && isUuid(target) ? target : null,
    status,
    statusLabel: inventoryStatusLabel(status),
    provider: String(row.provider || 'tor-onion'),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
    lastNoticeKind,
    lastNoticeTitle,
    lastMailStatus,
    lastMailDetail: String(row.last_customer_mail_detail || '').trim() || null,
    lastNoticeAt: String(row.last_customer_notice_at || '').trim() || null,
    canResendMail: false,
  };
  mapped.canResendMail = Boolean(resolveOnionNoticeForResend(row));
  return mapped;
}

export function applyOnionOutboxMailFallback(
  request: AdminOnionRequest,
  outbox: { status?: unknown; last_error?: unknown; updated_at?: unknown; subject?: unknown } | null,
): AdminOnionRequest {
  if (request.lastMailStatus || !outbox) return request;
  const classified = classifyOutboxMailStatus(outbox.status, outbox.last_error);
  return {
    ...request,
    lastMailStatus: classified.mail,
    lastMailDetail: classified.mailDetail,
    lastNoticeAt: request.lastNoticeAt || String(outbox.updated_at || '') || null,
    lastNoticeTitle: request.lastNoticeTitle || String(outbox.subject || '').trim() || null,
    canResendMail: request.canResendMail || classified.mail !== 'not_attempted',
  };
}

export function onionRequestMatchesQuery(row: AdminOnionRequest, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    row.name,
    row.id,
    row.userId,
    row.ownerEmail,
    row.onionHostname,
    row.targetServiceId,
    row.status,
    row.statusLabel,
    row.provider,
    row.lastMailStatus,
    row.lastNoticeTitle,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeAdminOnionRequests(rows: AdminOnionRequest[]) {
  return {
    total: rows.length,
    pendingManual: rows.filter((row) => row.status === 'pending_manual').length,
    active: rows.filter((row) => row.status === 'active').length,
    hostnameRecorded: rows.filter((row) => row.hostnameRecorded).length,
    disabled: rows.filter((row) => row.status === 'disabled').length,
  };
}
