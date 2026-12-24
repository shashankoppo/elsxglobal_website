/**
 * Staff VaultKV operator helpers — inventory mapping only.
 * Never dumps entry values on list/search, invents edge replication, or returns API keys.
 */

import {
  MAX_VALUE_BYTES,
  formatBytes,
  formatTtlLabel,
  isExpired,
  remainingTtlSeconds,
  sanitizeKvKey,
  utf8Bytes,
} from '@/lib/kv/keys';

export type AdminKvNamespace = {
  id: string;
  name: string;
  description: string;
  keyCount: number | null;
  sizeBytes: number | null;
  sizeLabel: string;
  status: 'recorded';
  inventoryStatusLabel: string;
  createdAt: string;
  updatedAt: string;
  tenantId: string;
  ownerEmail: string;
  edgeReplication: null;
  globalReadsMs: null;
};

export type AdminKvKeyIndex = {
  id: string;
  namespaceId: string;
  namespaceName: string;
  key: string;
  sizeBytes: number;
  sizeLabel: string;
  ttlSeconds: number | null;
  ttlLabel: string;
  expiresAt: string | null;
  updatedAt: string;
  tenantId: string;
  ownerEmail: string;
  status: 'stored' | 'expired';
  inventoryStatusLabel: string;
};

export type AdminKvKeyDetail = AdminKvKeyIndex & {
  value: string;
  createdAt: string;
};

type NamespaceRow = {
  id?: unknown;
  user_id?: unknown;
  name?: unknown;
  description?: unknown;
  created_at?: unknown;
  [key: string]: unknown;
};

type EntryRow = {
  id?: unknown;
  namespace_id?: unknown;
  user_id?: unknown;
  key?: unknown;
  value?: unknown;
  expires_at?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  [key: string]: unknown;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|hash/i;

/** Explicit staff columns. Values, API keys, and hashes stay out of list payloads. */
export const KV_NAMESPACE_STAFF_SELECT = 'id, user_id, name, description, created_at';

export const KV_ENTRY_LIST_SELECT = 'id, namespace_id, user_id, key, expires_at, created_at, updated_at';

/** Size scan stays server-side. Values are never copied into list/search responses. */
export const KV_ENTRY_SIZE_SELECT = 'namespace_id, key, value, expires_at';

/** Detail select includes the stored customer value for an explicit key open. */
export const KV_ENTRY_DETAIL_SELECT = 'id, namespace_id, user_id, key, value, expires_at, created_at, updated_at';

export const KV_INVENTORY_LIMIT = 200;
export const KV_ENTRY_SCAN_LIMIT = 2000;
export const KV_ENTRY_DETAIL_LIMIT = 500;
export const KV_MAX_VALUE_BYTES = MAX_VALUE_BYTES;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function stripKvSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { user_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  return isUuid(userId) ? userId : '';
}

export function staffKvBackendCopy() {
  return {
    configured: true,
    edge: false as const,
    replication: false as const,
    title: 'Account key-value inventory',
    detail:
      'Staff inventory lists stored customer namespaces and keys across accounts. Values stay off the list until a key is opened. TTL uses expires_at when a customer set one. Max stored value is 64 KB. This is inventory CRUD on the platform database. It is not a globally replicated edge KV and does not publish latency maps.',
  };
}

export function kvInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No KV namespaces',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function staffKeysCopy(available: boolean, rowCount: number) {
  if (available && rowCount > 0) {
    return {
      available: true,
      title: 'Stored keys',
      detail:
        'These rows are key names, size, and TTL stored for this customer namespace. Open a key to read the stored value. List search does not index values.',
    };
  }
  if (available) {
    return {
      available: true,
      title: 'No keys stored',
      detail: 'This namespace has no stored key rows. Empty is correct — nothing is simulated.',
    };
  }
  return {
    available: false,
    title: 'Keys unavailable',
    detail: 'Key inventory could not be read. The desk does not invent keys or values.',
  };
}

export function mapAdminNamespace(
  row: NamespaceRow,
  ownerEmail: string,
  keyCount: number | null = null,
  sizeBytes: number | null = null,
  updatedAt = '',
): AdminKvNamespace {
  const size = sizeBytes == null ? null : sizeBytes;
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    description: String(row.description || ''),
    keyCount,
    sizeBytes: size,
    sizeLabel: size == null ? 'Unavailable' : formatBytes(size),
    status: 'recorded',
    inventoryStatusLabel: 'Inventory recorded',
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: updatedAt || (row.created_at ? String(row.created_at) : ''),
    tenantId: String(row.user_id || ''),
    ownerEmail: ownerEmail || '',
    edgeReplication: null,
    globalReadsMs: null,
  };
}

export function mapAdminKeyIndex(
  row: EntryRow,
  namespaceName: string,
  ownerEmail: string,
  tenantId: string,
  sizeBytes: number,
): AdminKvKeyIndex {
  const expiresAt = row.expires_at ? String(row.expires_at) : null;
  const expired = isExpired(expiresAt);
  const ttlSeconds = remainingTtlSeconds(expiresAt);
  return {
    id: String(row.id || `${String(row.namespace_id || '')}:${String(row.key || '')}`),
    namespaceId: String(row.namespace_id || ''),
    namespaceName,
    key: String(row.key || ''),
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes),
    ttlSeconds,
    ttlLabel: formatTtlLabel(ttlSeconds, expiresAt),
    expiresAt,
    updatedAt: row.updated_at ? String(row.updated_at) : row.created_at ? String(row.created_at) : '',
    tenantId,
    ownerEmail: ownerEmail || '',
    status: expired ? 'expired' : 'stored',
    inventoryStatusLabel: expired ? 'Expired' : 'Stored',
  };
}

export function mapAdminKeyDetail(
  row: EntryRow,
  namespaceName: string,
  ownerEmail: string,
  tenantId: string,
): AdminKvKeyDetail {
  const value = String(row.value ?? '');
  return {
    ...mapAdminKeyIndex(row, namespaceName, ownerEmail, tenantId, utf8Bytes(value)),
    value,
    createdAt: row.created_at ? String(row.created_at) : '',
  };
}

export function namespaceMatchesQuery(namespace: AdminKvNamespace, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    namespace.name,
    namespace.description,
    namespace.id,
    namespace.tenantId,
    namespace.ownerEmail,
    namespace.inventoryStatusLabel,
    namespace.sizeLabel,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function keyMatchesQuery(entry: AdminKvKeyIndex, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    entry.key,
    entry.namespaceName,
    entry.namespaceId,
    entry.tenantId,
    entry.ownerEmail,
    entry.ttlLabel,
    entry.inventoryStatusLabel,
    entry.sizeLabel,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeNamespaces(namespaces: AdminKvNamespace[]) {
  return {
    namespaces: namespaces.length,
    keys: namespaces.reduce((sum, item) => sum + (item.keyCount || 0), 0),
    sizeBytes: namespaces.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    sizeLabel: formatBytes(namespaces.reduce((sum, item) => sum + (item.sizeBytes || 0), 0)),
    recorded: namespaces.filter((item) => item.status === 'recorded').length,
  };
}

export function aggregateEntryStats(
  sizeRows: Array<{ namespace_id?: unknown; key?: unknown; value?: unknown; expires_at?: unknown }>,
  now = Date.now(),
): {
  counts: Map<string, { keyCount: number; sizeBytes: number; updatedAt: string }>;
  sizeByKey: Map<string, number>;
} {
  const counts = new Map<string, { keyCount: number; sizeBytes: number; updatedAt: string }>();
  const sizeByKey = new Map<string, number>();
  for (const row of sizeRows) {
    const namespaceId = String(row.namespace_id || '');
    const key = String(row.key || '');
    if (!namespaceId || !key) continue;
    const sizeBytes = utf8Bytes(String(row.value ?? ''));
    sizeByKey.set(`${namespaceId}:${key}`, sizeBytes);
    if (isExpired(row.expires_at ? String(row.expires_at) : null, now)) continue;
    const current = counts.get(namespaceId) || { keyCount: 0, sizeBytes: 0, updatedAt: '' };
    current.keyCount += 1;
    current.sizeBytes += sizeBytes;
    counts.set(namespaceId, current);
  }
  return { counts, sizeByKey };
}

export function latestUpdatedAt(
  entries: Array<{ namespace_id?: unknown; updated_at?: unknown; created_at?: unknown }>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of entries) {
    const namespaceId = String(row.namespace_id || '');
    const stamp = String(row.updated_at || row.created_at || '');
    if (!namespaceId || !stamp) continue;
    const previous = map.get(namespaceId);
    if (!previous || stamp > previous) map.set(namespaceId, stamp);
  }
  return map;
}

export function parseStaffKvKey(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  return sanitizeKvKey(String(raw));
}

export function staffSafeKvRow(row: Record<string, unknown>): Record<string, unknown> {
  const cleaned = stripKvSecrets(row);
  delete cleaned.value;
  return cleaned;
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
