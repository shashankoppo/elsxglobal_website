/**
 * Staff services / credential-desk helpers.
 * List and search payloads never include customer passwords, usernames,
 * setup notes, or other credential columns. Reveal is a separate staff action.
 */

import {
  asText,
  credentialState,
  credentialStateLabel,
  isUuid,
} from '@/lib/portal/serviceDetail';

export { isUuid };

const SECRET_KEYS =
  /secret|password|token|credential|manual_setup_notes|ssh_public_key|username|api_key|access_endpoints|specs_json|firewall_rules/i;

/** Explicit staff columns. Credential fields stay out of list and search payloads. */
export const SERVICES_STAFF_SELECT =
  'id, user_id, org_id, reseller_id, order_id, plan_id, plan_name, hostname, domain, status, setup_status, provisioning_mode, adapter, location, ip_address, ipv6_address, os_template, billing_cycle, tier, web_console_url, control_panel_url, ssh_port, external_id, node_id, specs_json, created_at, issued_at, updated_at, next_renewal_at, renewal_date';

/** On-demand reveal columns. Used only by the dedicated staff reveal action. */
export const SERVICES_REVEAL_SELECT =
  'id, username, password, console_username, console_password, ssh_public_key, manual_setup_notes, ssh_port, web_console_url, control_panel_url';

export function stripServicesSecrets<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out as T;
}

export function credentialFlags(row: Record<string, unknown>) {
  const state = credentialState(row);
  const pending = state === 'awaiting_credentials' || state === 'awaiting_payment';
  const delivered = state === 'delivered';
  const domainRecord = /domain registration$/i.test(String(row.plan_name || '')) || String(row.tier || '') === 'domain';
  const credentialLabel = domainRecord && state === 'awaiting_credentials'
    ? 'Waiting for registrar or staff to complete registration'
    : domainRecord && state === 'not_applicable'
      ? 'Domain record; no server login'
      : state === 'not_applicable'
        ? 'Product desk; no server login'
        : credentialStateLabel(state);
  return {
    credential_state: state,
    credential_label: credentialLabel,
    credential_pending: pending,
    credential_delivered: delivered,
  };
}

export function mapStaffServiceListRow(
  row: Record<string, unknown>,
  extras: Record<string, unknown> = {},
): Record<string, unknown> {
  const safe = stripServicesSecrets(row);
  const specs = row.specs_json && typeof row.specs_json === 'object' ? (row.specs_json as Record<string, unknown>) : null;
  const registrar = specs?.registrar && typeof specs.registrar === 'object' ? (specs.registrar as Record<string, unknown>) : null;
  return {
    ...safe,
    ...credentialFlags(row),
    registrar_status: registrar ? String(registrar.status || '') : '',
    registrar_provider: registrar ? String(registrar.provider || '') : '',
    registrar_expires: registrar ? String(registrar.expires || '') : '',
    registrar_message: registrar ? String(registrar.message || '') : '',
    registrar_nameservers: registrar && Array.isArray(registrar.nameservers) ? registrar.nameservers : [],
    ...extras,
  };
}

export function staffSafeServiceRows(rows: unknown): Record<string, unknown>[] {
  return (Array.isArray(rows) ? rows : []).map((row) =>
    mapStaffServiceListRow((row || {}) as Record<string, unknown>),
  );
}

export function staffSafeServiceRow(
  row: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!row || typeof row !== 'object') return null;
  return mapStaffServiceListRow(row);
}

export function mapRevealedCredentials(row: Record<string, unknown>) {
  return {
    id: asText(row.id),
    username: asText(row.username),
    password: typeof row.password === 'string' ? row.password : '',
    console_username: asText(row.console_username),
    console_password: typeof row.console_password === 'string' ? row.console_password : '',
    ssh_public_key: asText(row.ssh_public_key),
    manual_setup_notes: asText(row.manual_setup_notes),
    ssh_port: row.ssh_port ?? 22,
    web_console_url: asText(row.web_console_url),
    control_panel_url: asText(row.control_panel_url),
  };
}

export function staffServicesPayloadLeaksSecret(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return (
    /"(console_)?password"\s*:/i.test(text) ||
    /"manual_setup_notes"\s*:/i.test(text) ||
    /"(console_)?username"\s*:/i.test(text) ||
    /"ssh_public_key"\s*:/i.test(text)
  );
}
