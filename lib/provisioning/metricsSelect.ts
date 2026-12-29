/**
 * Metrics and engine-context column allowlists.
 * Hosting passwords and infrastructure node API keys stay out of these queries.
 */

/** Customer metrics routes: identity and fulfillment mode only. */
export const METRICS_SERVICE_SELECT =
  'id, user_id, org_id, status, provisioning_mode, adapter';

/** Engine metrics context: allowlist plus adapter lookup fields. */
export const ENGINE_METRICS_CONTEXT_SELECT =
  'id, user_id, status, provisioning_mode, adapter, external_id, tier';

/**
 * Engine context columns. Credential fields (password, setup notes) stay out.
 * Hypervisor adapters receive settings separately and never serialize them.
 */
export const ENGINE_SERVICE_CONTEXT_SELECT =
  'id, user_id, order_id, status, provisioning_mode, adapter, external_id, tier, hostname, domain, plan_name, os_template, ssh_public_key, ip_address, ssh_port, username, web_console_url, control_panel_url, access_endpoints, specs_json';

export const ENGINE_ORDER_CONTEXT_SELECT =
  'id, plan_id, plan_tier, plan_name, domain, os_selection, user_email, user_id, notes, status';

export const ENGINE_SERVICE_CONTEXT_JOIN = `${ENGINE_SERVICE_CONTEXT_SELECT}, hosting_orders(${ENGINE_ORDER_CONTEXT_SELECT})`;

/** Node identity for a metrics probe. Never includes api_key. */
export const METRICS_NODE_SELECT = 'id, name, hostname, provider_type, status';

export function metricsPayloadLeaksSecret(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return (
    /"(console_)?password"\s*:/i.test(text) ||
    /"api_key"\s*:/i.test(text) ||
    /"manual_setup_notes"\s*:/i.test(text) ||
    /"proxmox_token_secret"\s*:/i.test(text) ||
    /"pterodactyl_api_key"\s*:/i.test(text)
  );
}

const SECRET_METRIC_KEYS = /^(password|console_password|console_username|api_key|manual_setup_notes|username|token|secret)$/i;

/** Drop any secret keys an adapter payload might have echoed. */
export function stripMetricsSecrets<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (SECRET_METRIC_KEYS.test(key)) continue;
    out[key] = value;
  }
  return out as T;
}
