/**
 * Customer portal hosting_services payloads.
 * List, purchases, and dashboard rows never include passwords, usernames,
 * or setup notes. Service detail may return credentials only to the owning
 * session after staff or adapter delivery.
 */

import { credentialState } from '@/lib/portal/serviceDetail';

const LIST_SECRET_KEYS = /^(password|username|manual_setup_notes|ssh_public_key)$/i;

/** Explicit list columns. Credential fields stay out of purchases and dashboards. */
export const CUSTOMER_SERVICE_LIST_SELECT =
  'id, user_id, org_id, order_id, plan_id, plan_name, hostname, domain, status, setup_status, provisioning_mode, adapter, location, ip_address, ipv6_address, os_template, billing_cycle, tier, web_console_url, control_panel_url, ssh_port, specs_json, created_at, updated_at, next_renewal_at, renewal_date';

/**
 * Owner service-desk columns. Credential fields are selected so the detail
 * assembler can compute delivery state; the JSON still gates secrets.
 */
export const CUSTOMER_SERVICE_DETAIL_SELECT =
  `${CUSTOMER_SERVICE_LIST_SELECT}, username, password, ssh_public_key, manual_setup_notes, access_endpoints`;

export function stripCustomerServiceSecrets<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of Object.keys(out)) {
    if (LIST_SECRET_KEYS.test(key)) delete out[key];
  }
  return out as T;
}

export function customerSafeServiceRows(rows: unknown): Record<string, unknown>[] {
  return (Array.isArray(rows) ? rows : []).map((row) =>
    stripCustomerServiceSecrets((row || {}) as Record<string, unknown>),
  );
}

export function customerSafeServiceRow(
  row: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!row || typeof row !== 'object') return null;
  return stripCustomerServiceSecrets(row);
}

export function customerOwnsService(service: Record<string, unknown>, callerId: string): boolean {
  return Boolean(callerId) && String(service.user_id || '') === callerId;
}

/** Owner may see delivered login, password, and notes on the service desk. */
export function customerMayReceiveCredentials(
  service: Record<string, unknown>,
  callerId: string,
): boolean {
  return customerOwnsService(service, callerId) && credentialState(service) === 'delivered';
}

export function customerServicesPayloadLeaksSecret(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return (
    /"password"\s*:/i.test(text) ||
    /"manual_setup_notes"\s*:/i.test(text) ||
    /"username"\s*:/i.test(text) ||
    /"ssh_public_key"\s*:/i.test(text)
  );
}
