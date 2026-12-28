const SECRET_KEYS = [
  'pterodactyl_api_key',
  'proxmox_secret',
  'proxmox_token_secret',
  'hestiacp_password',
  'hestiacp_access_key',
  'cyberpanel_admin_pass',
  'powerdns_api_key',
  'minio_secret_key',
  'litellm_master_key',
  'frp_server_token',
  'rabbitmq_password',
  'coolify_api_key',
  'k3s_bearer_token',
  'domains_api_key',
  'namecheap_api_key',
  'cpanel_api_token',
] as const;

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function configured(value: unknown): boolean {
  return Boolean(text(value));
}

export function aliasProvisioningSettings(row: Record<string, unknown>): Record<string, unknown> {
  const next = { ...row };
  const proxmoxSecret = text(next.proxmox_token_secret) || text(next.proxmox_secret);
  if (proxmoxSecret) {
    next.proxmox_secret = proxmoxSecret;
    next.proxmox_token_secret = proxmoxSecret;
  }
  const hestiaUser = text(next.hestiacp_username) || text(next.hestiacp_user);
  if (hestiaUser) {
    next.hestiacp_username = hestiaUser;
    next.hestiacp_user = hestiaUser;
  }
  return next;
}

export function maskProvisioningSettingsForAdmin(row: Record<string, unknown> | null): Record<string, unknown> {
  const aliased = aliasProvisioningSettings(row || {});
  const masked: Record<string, unknown> = { ...aliased, id: 1 };
  for (const key of SECRET_KEYS) {
    masked[`${key}_configured`] = configured(aliased[key]);
    masked[key] = '';
  }
  return masked;
}

export function mergeProvisioningSettingsForSave(
  existing: Record<string, unknown> | null,
  incoming: unknown
): Record<string, unknown> {
  const prev = aliasProvisioningSettings(existing || {});
  const src = incoming && typeof incoming === 'object' ? (incoming as Record<string, unknown>) : {};
  const next: Record<string, unknown> = { ...prev, ...src, id: 1 };
  for (const key of SECRET_KEYS) {
    delete next[`${key}_configured`];
    if (!text(src[key])) next[key] = text(prev[key]);
  }
  const aliased = aliasProvisioningSettings(next);
  if (typeof aliased.litellm_base_url === 'string') {
    aliased.litellm_base_url = String(aliased.litellm_base_url).trim().replace(/\/+$/, '');
  }
  return aliased;
}
