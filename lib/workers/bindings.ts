/** Stored worker bindings. /w invoke injects the binding map as env; secret values stay hashed. */

export const DESK_BINDING_TYPES = ['kv_namespace', 'queue', 'secret'] as const;
export type DeskBindingType = (typeof DESK_BINDING_TYPES)[number];

const BINDING_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type StoredWorkerBinding = {
  id: string;
  workerId: string;
  type: string;
  name: string;
  resource: string;
  createdAt: string;
};

export type AttachableResource = {
  id: string;
  name: string;
  kind: 'kv_namespace' | 'queue' | 'secret';
};

export function bindingsInvokeCopy() {
  return {
    injectedAtInvoke: true,
    detail:
      'Bindings are stored on the worker record and passed into /w/<name>/ as env. Secret values are not recovered; the script receives the secret name only.',
  };
}

export function sanitizeBindingType(raw: unknown): DeskBindingType | null {
  const value = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
  if (value === 'kv' || value === 'kv_namespace' || value === 'namespace') return 'kv_namespace';
  if (value === 'queue') return 'queue';
  if (value === 'secret' || value === 'secret_name') return 'secret';
  return null;
}

export function sanitizeBindingName(raw: unknown): string | null {
  const name = String(raw || '').trim();
  if (!BINDING_NAME_RE.test(name)) return null;
  return name;
}

export function sanitizeBindingResource(raw: unknown): string | null {
  const value = String(raw || '').trim();
  if (!value || value.length > 120) return null;
  if (/[\0\r\n\t]/.test(value)) return null;
  if (value.includes('..')) return null;
  return value;
}

export function isBindingUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function mapBindingRow(row: {
  id?: string | null;
  worker_id?: string | null;
  binding_type?: string | null;
  binding_name?: string | null;
  target_resource?: string | null;
  created_at?: string | null;
}): StoredWorkerBinding {
  return {
    id: String(row.id || ''),
    workerId: String(row.worker_id || ''),
    type: String(row.binding_type || ''),
    name: String(row.binding_name || ''),
    resource: String(row.target_resource || ''),
    createdAt: String(row.created_at || ''),
  };
}

/**
 * Shape agent 4 can pass into invoke later.
 * Secret values are never included — only the stored secret name.
 */
export function runtimeBindingMap(bindings: StoredWorkerBinding[]): Record<
  string,
  { type: string; resource: string }
> {
  const env: Record<string, { type: string; resource: string }> = {};
  for (const binding of bindings) {
    if (!binding.name) continue;
    env[binding.name] = { type: binding.type, resource: binding.resource };
  }
  return env;
}
