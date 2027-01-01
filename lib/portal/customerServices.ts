/**
 * Customer portal hosting_services payloads.
 * List, purchases, and dashboard rows never include passwords, usernames,
 * or setup notes. Service detail and the browser console may return
 * credentials only to the owning session after staff or adapter delivery.
 */

import { resolveConsoleAccess, resolveServerAccess } from '@/lib/console/accessFields';
import { resolveServiceConsole } from '@/lib/console/guacamole';
import { customerFacingIp } from '@/lib/platform/publicSite';
import {
  asText,
  credentialState,
  credentialStateLabel,
  serviceConsoleBound,
  type ServiceRow,
} from '@/lib/portal/serviceDetail';
import {
  CUSTOMER_ONE_CLICK_INSTALL_SELECT,
  CUSTOMER_ONE_CLICK_LIST_SELECT,
  CUSTOMER_SERVER_ACTION_SELECT,
  CUSTOMER_SERVICE_CONSOLE_SELECT,
  CUSTOMER_SERVICE_DETAIL_SELECT,
  CUSTOMER_SERVICE_LIST_SELECT,
} from '@/lib/portal/customerServiceSelect';

export {
  CUSTOMER_ONE_CLICK_INSTALL_SELECT,
  CUSTOMER_ONE_CLICK_LIST_SELECT,
  CUSTOMER_SERVER_ACTION_SELECT,
  CUSTOMER_SERVICE_CONSOLE_SELECT,
  CUSTOMER_SERVICE_DETAIL_SELECT,
  CUSTOMER_SERVICE_LIST_SELECT,
};

const LIST_SECRET_KEYS = /^(password|username|console_password|console_username|manual_setup_notes|ssh_public_key)$/i;

export type CustomerConsolePayload = {
  url: string | null;
  mode: 'link' | 'embed' | 'none';
  reason: string | null;
  pending: boolean;
  serviceName: string;
  login: string | null;
  password: string | null;
  consoleLogin: string | null;
  consolePassword: string | null;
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
  grant?: { mayCredentials: boolean } | null,
): CustomerConsolePayload {
  const showSecrets = customerMayReceiveCredentials(service, callerId, grant);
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
    ? resolveServerAccess(service)
    : { login: '', password: '', remainder: '' };
  const consoleAccess = showSecrets ? resolveConsoleAccess(service) : { login: '', password: '' };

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
    consoleLogin: consoleAccess.login || null,
    consolePassword: consoleAccess.password || null,
    sshUser: showSecrets ? asText(service.username) || 'root' : 'root',
    sshPort,
    staticIp: customerFacingIp(asText(service.ip_address)),
    osTemplate: asText(service.os_template) || null,
    renewsAt: asText(service.next_renewal_at) || asText(service.renewal_date) || null,
  };
}

export function stripCustomerServiceSecrets<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of Object.keys(out)) {
    if (LIST_SECRET_KEYS.test(key)) delete out[key];
  }
  if ('ip_address' in out) out.ip_address = customerFacingIp(out.ip_address);
  if ('ipv6_address' in out) out.ipv6_address = customerFacingIp(out.ipv6_address);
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

/** Owner or operator seat may see delivered login, password, and notes. */
export function customerMayReceiveCredentials(
  service: Record<string, unknown>,
  callerId: string,
  grant?: { mayCredentials: boolean } | null,
): boolean {
  if (credentialState(service) !== 'delivered') return false;
  if (grant) return grant.mayCredentials;
  return customerOwnsService(service, callerId);
}

export function customerServicesPayloadLeaksSecret(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return (
    /"(console_)?password"\s*:/i.test(text) ||
    /"manual_setup_notes"\s*:/i.test(text) ||
    /"(console_)?username"\s*:/i.test(text) ||
    /"ssh_public_key"\s*:/i.test(text)
  );
}
