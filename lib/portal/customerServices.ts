/**
 * Customer portal hosting_services payloads.
 * List, purchases, and dashboard rows never include passwords, usernames,
 * or setup notes. Service detail and the browser console may return
 * credentials only to the owning session after staff or adapter delivery.
 */

import { resolveAccessFields } from '@/lib/console/accessFields';
import { resolveServiceConsole } from '@/lib/console/guacamole';
import {
  asText,
  credentialState,
  credentialStateLabel,
  serviceConsoleBound,
  type ServiceRow,
} from '@/lib/portal/serviceDetail';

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

/**
 * Console columns. Credential fields are selected so the assembler can compute
 * delivery state; JSON still withholds login and password until delivery.
 */
export const CUSTOMER_SERVICE_CONSOLE_SELECT =
  'id, user_id, plan_name, hostname, domain, status, setup_status, ip_address, os_template, ssh_port, web_console_url, specs_json, access_endpoints, username, password, manual_setup_notes, next_renewal_at, renewal_date';

/** One-click GET list. Credential columns stay out of the picker payload. */
export const CUSTOMER_ONE_CLICK_LIST_SELECT =
  'id, user_id, plan_name, status, setup_status, ip_address, hostname';

/**
 * One-click POST owner row. Password and notes are selected only so the
 * server can gate delivery and, after that gate, SSH to the recorded host.
 * JSON responses must never serialize those fields.
 */
export const CUSTOMER_ONE_CLICK_INSTALL_SELECT =
  `${CUSTOMER_ONE_CLICK_LIST_SELECT}, domain, specs_json, ssh_port, username, password, manual_setup_notes`;

/**
 * Server-action owner row. Credential columns are loaded only so the route
 * can compute delivery state and, after that gate, apply a password reset
 * on the recorded service. List/GET/action JSON must never serialize them.
 * A successful owner reset may return the new password once.
 */
export const CUSTOMER_SERVER_ACTION_SELECT =
  `${CUSTOMER_SERVICE_LIST_SELECT}, username, password, manual_setup_notes, access_endpoints`;

export type CustomerConsolePayload = {
  url: string | null;
  mode: 'link' | 'embed' | 'none';
  reason: string | null;
  pending: boolean;
  serviceName: string;
  login: string | null;
  password: string | null;
  sshUser: string;
  sshPort: number;
  staticIp: string | null;
  osTemplate: string | null;
  renewsAt: string | null;
};

function pendingConsoleReason(service: ServiceRow): string {
  const state = credentialState(service);
  if (state === 'awaiting_payment') return credentialStateLabel(state);
  if (state === 'awaiting_credentials') return credentialStateLabel(state);
  return 'Console credentials are not delivered yet.';
}

/**
 * Console JSON for the owning customer. Login and password appear only after
 * delivery. Launch URL appears only when the service has a bound console.
 */
export function assembleCustomerServiceConsole(
  service: ServiceRow,
  callerId: string,
): CustomerConsolePayload {
  const showSecrets = customerMayReceiveCredentials(service, callerId);
  const bound = serviceConsoleBound(service);
  const launch = bound
    ? resolveServiceConsole({
        web_console_url: asText(service.web_console_url) || null,
        access_endpoints: (service.access_endpoints as Record<string, unknown> | null) || null,
        specs_json: (service.specs_json as Record<string, unknown> | null) || null,
      })
    : {
        url: null as string | null,
        mode: 'none' as const,
        reason: 'No console URL or Guacamole connection id on this service yet.',
      };

  const access = showSecrets
    ? resolveAccessFields({
        notes: service.manual_setup_notes,
        password: service.password,
        login: service.username,
      })
    : { login: '', password: '', remainder: '' };

  const sshPort = Number(service.ssh_port || 22) || 22;
  const pending = !showSecrets;

  let url = launch.url;
  let mode = launch.mode;
  let reason = launch.reason || null;
  if (pending) {
    url = null;
    mode = 'none';
    reason = pendingConsoleReason(service);
  } else if (!url) {
    mode = 'none';
    reason = reason || 'This server does not have a browser console session yet.';
  }

  return {
    url,
    mode,
    reason,
    pending,
    serviceName: asText(service.plan_name) || 'Service console',
    login: showSecrets ? access.login || asText(service.username) || null : null,
    password: showSecrets ? access.password || null : null,
    sshUser: showSecrets ? asText(service.username) || 'root' : 'root',
    sshPort,
    staticIp: asText(service.ip_address) || null,
    osTemplate: asText(service.os_template) || null,
    renewsAt: asText(service.next_renewal_at) || asText(service.renewal_date) || null,
  };
}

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
