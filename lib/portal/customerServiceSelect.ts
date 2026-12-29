/**
 * Client-safe hosting_services column lists.
 * Portal pages and the portal store import these strings only.
 * Server assemblers that touch cookies, Guacamole, or platform controls
 * stay in customerServices.ts.
 */

/** Explicit list columns. Credential fields stay out of purchases and dashboards. */
export const CUSTOMER_SERVICE_LIST_SELECT =
  'id, user_id, org_id, order_id, plan_id, plan_name, hostname, domain, status, setup_status, provisioning_mode, adapter, location, ip_address, ipv6_address, os_template, billing_cycle, tier, web_console_url, control_panel_url, ssh_port, specs_json, created_at, issued_at, updated_at, next_renewal_at, renewal_date';

export const CUSTOMER_SERVICE_LIST_SELECT_FALLBACK = CUSTOMER_SERVICE_LIST_SELECT.replace(', issued_at', '');

/**
 * Owner service-desk columns. Credential fields are selected so the detail
 * assembler can compute delivery state; the JSON still gates secrets.
 */
export const CUSTOMER_SERVICE_DETAIL_SELECT =
  `${CUSTOMER_SERVICE_LIST_SELECT}, username, password, console_username, console_password, ssh_public_key, manual_setup_notes, access_endpoints`;

export const CUSTOMER_SERVICE_DETAIL_SELECT_FALLBACK =
  `${CUSTOMER_SERVICE_LIST_SELECT_FALLBACK}, username, password, ssh_public_key, manual_setup_notes, access_endpoints`;

/**
 * Console columns. Credential fields are selected so the assembler can compute
 * delivery state; JSON still withholds login and password until delivery.
 */
export const CUSTOMER_SERVICE_CONSOLE_SELECT_FALLBACK =
  'id, user_id, plan_name, hostname, domain, status, setup_status, ip_address, os_template, ssh_port, web_console_url, specs_json, access_endpoints, username, password, manual_setup_notes, next_renewal_at, renewal_date';

export const CUSTOMER_SERVICE_CONSOLE_SELECT =
  `${CUSTOMER_SERVICE_CONSOLE_SELECT_FALLBACK}, console_username, console_password`;

/** One-click GET list. Credential columns stay out of the picker payload. */
export const CUSTOMER_ONE_CLICK_LIST_SELECT =
  'id, user_id, plan_id, plan_name, status, setup_status, ip_address, hostname, os_template, specs_json';

/**
 * One-click POST owner row. Password and notes are selected only so the
 * server can gate delivery and, after that gate, SSH to the recorded host.
 * JSON responses must never serialize those fields.
 */
export const CUSTOMER_ONE_CLICK_INSTALL_SELECT =
  `${CUSTOMER_ONE_CLICK_LIST_SELECT}, org_id, domain, ssh_port, username, password, console_username, console_password, manual_setup_notes`;

/**
 * Server-action owner row. Credential columns are loaded only so the route
 * can compute delivery state and, after that gate, apply a password reset
 * on the recorded service. List/GET/action JSON must never serialize them.
 * A successful owner reset may return the new password once.
 */
export const CUSTOMER_SERVER_ACTION_SELECT =
  `${CUSTOMER_SERVICE_LIST_SELECT}, username, password, manual_setup_notes, access_endpoints`;
