/**
 * Staff infrastructure-node helpers.
 * List/detail payloads never return node API keys, tokens, or passwords.
 * Presence may be shown as Configured / Not configured, with at most a
 * prefix/last4 mask. Setting or rotating a key is an on-demand write.
 */

const SECRET_KEYS =
  /secret|password|token|credential|access_key|private_key|ssh_key|api_key$/i;

const STAFF_WRITE_FIELDS = [
  'id',
  'name',
  'provider_type',
  'hostname',
  'status',
  'ssh_port',
  'region',
  'capacity_cpu',
  'capacity_ram_gb',
  'capacity_storage_gb',
  'notes',
  'ip_address',
  'cpu_cores',
  'ram_gb',
  'port',
] as const;

/** Explicit staff columns. Secret fields stay out of every list and detail payload. */
export const INFRA_NODE_STAFF_SELECT =
  'id, name, provider_type, hostname, status, created_at, ssh_port, region, capacity_cpu, capacity_ram_gb, capacity_storage_gb, notes, ip_address, cpu_cores, ram_gb, port, last_heartbeat_at, last_seen_at, updated_at';

export const INFRA_NODE_STAFF_SELECT_CORE =
  'id, name, provider_type, hostname, status, created_at, ssh_port, region, capacity_cpu, capacity_ram_gb, capacity_storage_gb, notes';

/** Server-only presence query. Never JSON-serialize these rows. */
export const INFRA_NODE_KEY_PRESENCE_SELECT = 'id, api_key';

export const INFRA_NODE_PROBE_SELECT = 'id, hostname, ip_address, provider_type, port';

export const INFRA_NODE_PROBE_SELECT_CORE = 'id, hostname, provider_type';

export const INFRA_NODE_STATUS_SELECT = 'id, status';

export function isMissingNodeColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  return code === '42703' || code === 'PGRST204' || /column .* does not exist/i.test(message);
}

export function maskNodeSecret(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  if (value.length <= 4) return '••••';
  const prefixLen = Math.min(4, value.length - 4);
  return `${value.slice(0, prefixLen)}…${value.slice(-4)}`;
}

export function nodeKeyConfigured(raw: unknown): boolean {
  return String(raw ?? '').trim().length > 0;
}

export function nodeKeyLabel(configured: boolean): 'Configured' | 'Not configured' {
  return configured ? 'Configured' : 'Not configured';
}

export function stripNodeSecrets<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out as T;
}

export function staffSafeNodeRow(
  row: Record<string, unknown>,
  storedKey?: unknown,
): Record<string, unknown> {
  const keySource = storedKey !== undefined ? storedKey : row.api_key;
  const configured = nodeKeyConfigured(keySource);
  const out = stripNodeSecrets(row);
  out.api_key_configured = configured;
  out.api_key_label = nodeKeyLabel(configured);
  out.api_key_masked = configured ? maskNodeSecret(keySource) : '';
  if (out.cpu_cores == null && out.capacity_cpu != null) out.cpu_cores = out.capacity_cpu;
  if (out.ram_gb == null && out.capacity_ram_gb != null) out.ram_gb = out.capacity_ram_gb;
  return out;
}

export function staffPayloadLeaksNodeSecret(payload: unknown): boolean {
  const text = JSON.stringify(payload ?? {});
  return /"api_key"\s*:|"password"\s*:|"token"\s*:/i.test(text);
}

export function sanitizeStaffNodeWrite(node: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const src = node && typeof node === 'object' ? node : {};
  const out: Record<string, unknown> = {};
  for (const key of STAFF_WRITE_FIELDS) {
    if (src[key] !== undefined) out[key] = src[key];
  }
  if (out.provider_type !== undefined) {
    out.provider_type = String(out.provider_type ?? '')
      .trim()
      .toLowerCase();
  }
  const hostname = String(out.hostname ?? '').trim();
  if (hostname) out.hostname = hostname;
  else if (out.provider_type === 'local-compute' || out.provider_type === 'local' || out.provider_type === 'docker') {
    out.hostname = 'local';
  }
  const nextKey = String(src.api_key ?? '').trim();
  if (nextKey) out.api_key = nextKey;
  return out;
}

export function readNodeSecretWrite(payload: Record<string, unknown> | null | undefined): string {
  if (!payload || typeof payload !== 'object') return '';
  return String(payload.api_key ?? payload.secret ?? '').trim();
}
