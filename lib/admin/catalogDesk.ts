/**
 * Staff catalog inventory helpers.
 * Rows are stored account control records. This desk does not invent fleet metrics.
 */

import { CATALOG_GROUPS, CATALOG_SERVICES, catalogServiceById, inventoryKinds } from '@/lib/portal/service-catalog';
import { asRecord } from '@/lib/catalog/names';

export const CATALOG_STAFF_SELECT =
  'id, user_id, kind, name, status, environment, metadata, revision, created_at, updated_at';

export const CATALOG_EVENT_SELECT = 'id, action, outcome, detail, created_at';

export const CATALOG_INVENTORY_LIMIT = 500;
export const CATALOG_EVENT_LIMIT = 50;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|hash|value/i;

export const CATALOG_STAFF_ACTIONS = ['disable', 'enable', 'delete'] as const;
export type CatalogStaffAction = (typeof CATALOG_STAFF_ACTIONS)[number];

export type AdminCatalogRecord = {
  id: string;
  kind: string;
  name: string;
  status: string;
  statusLabel: string;
  environment: string;
  ownerId: string;
  ownerEmail: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  metadata: Record<string, string>;
};

export type AdminCatalogEvent = {
  id: string;
  action: string;
  outcome: string;
  detail: string;
  createdAt: string;
};

export type AdminCatalogDesk = {
  kind: string;
  label: string;
  group: string;
  groupLabel: string;
  summary: string;
  href: string;
};

const KIND_SET = new Set(inventoryKinds());

export function isCatalogKind(kind: string): boolean {
  return KIND_SET.has(kind);
}

export function catalogAdminNavId(kind: string): string {
  return `catalog-${kind}`;
}

export function catalogAdminHref(kind: string): string {
  return `/admin/catalog/${kind}/`;
}

export function catalogAdminDesks(): AdminCatalogDesk[] {
  return inventoryKinds().map((kind) => {
    const service = catalogServiceById(kind);
    const group = service?.group || 'settings';
    const groupLabel = CATALOG_GROUPS.find((row) => row.id === group)?.label || group;
    return {
      kind,
      label: service?.label || kind,
      group,
      groupLabel,
      summary: service?.summary || 'Stored catalog records for this desk.',
      href: catalogAdminHref(kind),
    };
  });
}

export function catalogAdminDesk(kind: string): AdminCatalogDesk | null {
  if (!isCatalogKind(kind)) return null;
  return catalogAdminDesks().find((desk) => desk.kind === kind) || null;
}

export function catalogAdminNavItems() {
  return [
    {
      id: 'catalog',
      href: '/admin/catalog/',
      label: 'Catalog desks',
      manages: 'Staff index of the 61 account catalog desks and stored inventory records',
    },
    ...catalogAdminDesks().map((desk) => ({
      id: catalogAdminNavId(desk.kind),
      href: desk.href,
      label: desk.label,
      manages: `Staff inventory of ${desk.label} catalog records across accounts. Stored rows only.`,
    })),
  ];
}

export function catalogAdminHubs() {
  const desks = catalogAdminDesks();
  const groups = [...new Set(desks.map((desk) => desk.group))];
  return [
    { id: 'catalog-index', label: 'All catalog desks', icon: 'catalog', items: ['catalog'] },
    ...groups.map((group) => {
      const rows = desks.filter((desk) => desk.group === group);
      return {
        id: `catalog-${group}`,
        label: rows[0]?.groupLabel || group,
        icon: 'catalog',
        items: rows.map((desk) => catalogAdminNavId(desk.kind)),
      };
    }),
  ];
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function isCatalogStaffAction(value: string): value is CatalogStaffAction {
  return (CATALOG_STAFF_ACTIONS as readonly string[]).includes(value);
}

export function staffCatalogBackendCopy(label: string) {
  return {
    fleet: false as const,
    metrics: false as const,
    title: `${label} catalog inventory`,
    detail:
      'Staff inventory lists stored catalog records across accounts. Status, owner, and created time come from the platform database. Empty stays empty. This is inventory and control of account records. It is not a live edge fleet and does not publish request, hit, or latency metrics.',
  };
}

export function catalogInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No catalog records',
    hint: 'No stored records are on this desk yet. Empty stays empty.',
  };
}

export function stripCatalogSecrets(metadata: unknown): Record<string, string> {
  const source = asRecord(metadata);
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (SECRET_KEYS.test(key)) continue;
    if (value == null) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = String(value).slice(0, 300);
    }
  }
  return out;
}

export function statusLabel(status: string): string {
  const value = status.trim().toLowerCase();
  if (value === 'disabled') return 'Disabled';
  if (value === 'recorded') return 'Recorded';
  if (!value) return 'Recorded';
  return status;
}

export function mapAdminCatalogRecord(
  row: Record<string, unknown>,
  ownerEmail = '',
): AdminCatalogRecord {
  const status = String(row.status || 'recorded');
  return {
    id: String(row.id || ''),
    kind: String(row.kind || ''),
    name: String(row.name || ''),
    status,
    statusLabel: statusLabel(status),
    environment: row.environment ? String(row.environment) : '',
    ownerId: String(row.user_id || ''),
    ownerEmail: ownerEmail || '',
    createdAt: row.created_at ? String(row.created_at) : '',
    updatedAt: row.updated_at ? String(row.updated_at) : '',
    revision: Number(row.revision) || 1,
    metadata: stripCatalogSecrets(row.metadata),
  };
}

export function mapAdminCatalogEvent(row: Record<string, unknown>): AdminCatalogEvent {
  return {
    id: String(row.id || ''),
    action: String(row.action || ''),
    outcome: String(row.outcome || ''),
    detail: String(row.detail || ''),
    createdAt: row.created_at ? String(row.created_at) : '',
  };
}

export function catalogRecordMatchesQuery(record: AdminCatalogRecord, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    record.name,
    record.id,
    record.kind,
    record.status,
    record.statusLabel,
    record.environment,
    record.ownerId,
    record.ownerEmail,
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeCatalogRecords(records: AdminCatalogRecord[]) {
  const owners = new Set(records.map((row) => row.ownerId).filter(Boolean));
  return {
    total: records.length,
    recorded: records.filter((row) => row.status !== 'disabled').length,
    disabled: records.filter((row) => row.status === 'disabled').length,
    owners: owners.size,
  };
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

export function catalogKindsForAdmin(): string[] {
  return inventoryKinds();
}

export function catalogServiceCount(): number {
  return CATALOG_SERVICES.filter((service) => service.inventoryKind).length;
}
