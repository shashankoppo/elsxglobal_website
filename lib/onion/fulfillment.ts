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
} from '@/lib/onion/inventory';

export const ONION_ADMIN_SELECT =
  'id, user_id, name, onion_hostname, target_service_id, status, provider, created_at, updated_at';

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
  return {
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
