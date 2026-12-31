import { CATALOG_SERVICES, catalogServiceById, type CatalogGroupId, type CatalogService } from '@/lib/portal/service-catalog';
import { leavesForService, type CatalogLeaf } from '@/lib/portal/catalog-leaves';
import { deskComms } from '@/lib/portal/desk-comms';

export type DeskSection =
  | 'build'
  | 'protect'
  | 'networking'
  | 'observability'
  | 'storage'
  | 'database'
  | 'images'
  | 'zeroTrust'
  | 'security'
  | 'domains'
  | 'account'
  | 'enterprise'
  | 'remaining';

export type DeskApiBinding = {
  mode: 'catalog' | 'dedicated' | 'page';
  list: string;
  create: string;
  action: string;
  remove: string;
};

export type DeskRow = {
  id: string;
  name: string;
  status: string;
  environment: string | null;
  metadata: Record<string, unknown>;
  revision?: number;
  updated_at?: string;
};

export type DeskContract = {
  id: string;
  label: string;
  href: string;
  group: CatalogGroupId;
  section: DeskSection;
  summary: string;
  honesty: string;
  existingDesk: boolean;
  inventoryKind?: string;
  enterpriseOnly: boolean;
  api: DeskApiBinding;
  leaves: CatalogLeaf[];
  fields: CatalogService['fields'];
  operator: string[];
};

const HONESTY: Record<string, string> = {
  workers: 'Scripts invoke at /w/<name>/ on this deployment. Isolate fleets are not attached.',
  pages: 'Projects store a git remote. Deployment answers at /p/<name>/ when a build is recorded.',
  queues: 'Publish, consume, ack, and purge run on this deployment.',
  containers: 'Namespace inventory is stored here. Orchestrator actions stay unavailable until a runtime is attached.',
  'object-storage': 'Objects answer at /s/<bucket>/<key> on this deployment.',
  kv: 'Keys stay in the platform store on this deployment.',
  dns: 'Zones and records are stored here. Public resolution follows nameserver delegation.',
  'managed-sql': 'Request rows are stored here. The query runner stays unattached until a host is recorded.',
  tunnels: 'Named tunnels check in through the VaultHost connector on this deployment.',
  waf: 'Detect or block policies inspect /c/ and /w/ on this deployment.',
  ssl: 'Issuer and expiry come from a live TLS handshake. Catalog does not mint certificates.',
  cache: 'Cache policies answer at /c/<name>/ on this deployment.',
  'ai-gateway': 'Completions run after the gateway probe succeeds.',
  'domain-list': 'Registrar controls use the NameSilo reseller API.',
};

export function sectionForGroup(group: CatalogGroupId): DeskSection {
  if (group === 'compute' || group === 'ai') return 'build';
  if (group === 'security' || group === 'delivery' || group === 'abuse' || group === 'threat') return 'protect';
  if (group === 'networking') return 'networking';
  if (group === 'observability') return 'observability';
  if (group === 'storage') return 'storage';
  if (group === 'database') return 'database';
  if (group === 'images') return 'images';
  if (group === 'zeroTrust') return 'zeroTrust';
  if (group === 'domains') return 'domains';
  if (group === 'enterprise') return 'enterprise';
  if (group === 'settings' || group === 'account' || group === 'billing') return 'account';
  return 'remaining';
}

function apiFor(service: CatalogService): DeskApiBinding {
  return deskComms(service).api;
}

export function deskContract(service: CatalogService): DeskContract {
  return {
    id: service.id,
    label: service.label,
    href: service.href,
    group: service.group,
    section: sectionForGroup(service.group),
    summary: service.summary,
    honesty: HONESTY[service.id] || 'Records stay on this account. Empty stays empty until a write succeeds.',
    existingDesk: Boolean(service.existingDesk),
    inventoryKind: service.inventoryKind,
    enterpriseOnly: Boolean(service.enterpriseOnly),
    api: apiFor(service),
    leaves: leavesForService(service),
    fields: service.fields,
    operator: service.operator,
  };
}

export function deskContractById(id: string): DeskContract | null {
  const service = catalogServiceById(id);
  return service ? deskContract(service) : null;
}

export function allDeskContracts(): DeskContract[] {
  return CATALOG_SERVICES.map(deskContract);
}

export function contractsForSection(section: DeskSection): DeskContract[] {
  return allDeskContracts().filter((item) => item.section === section);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function rowName(row: Record<string, unknown>): string {
  return String(row.name || row.domain || row.hostname || row.title || row.subject || row.id || 'record');
}

export function extractDeskRows(payload: unknown): DeskRow[] {
  const root = asRecord(payload);
  const data = asRecord(root.data && typeof root.data === 'object' ? root.data : root);
  const candidates: unknown[] = [data.resources, data.records, data.workers, data.queues, data.projects, data.buckets, data.namespaces, data.zones, data.databases, data.tunnels, data.policies, data.containers, data.domains, data.items, data.services, data.mailboxes, data.installs, data.catalog, data.connectors, data.events, data.tickets, data.notifications, data.organizations, data.sites, data.keys, data.apps, data.entities, data.listings, root.services, root.mailboxes, root.resources];
  for (const value of Object.values(data)) candidates.push(value);
  for (const candidate of candidates) {
    if (!Array.isArray(candidate) || candidate.length === 0) continue;
    if (!candidate[0] || typeof candidate[0] !== 'object') continue;
    return candidate.map((item, index) => {
      const row = asRecord(item);
      return {
        id: String(row.id || row.name || row.domain || index),
        name: rowName({ ...row, name: row.name || row.slug || row.display_name || row.local_part || row.email || row.subject }),
        status: String(row.status || row.inventoryStatusLabel || row.inventoryStatus || 'recorded'),
        environment: row.environment ? String(row.environment) : null,
        metadata: asRecord(row.metadata || row),
        revision: typeof row.revision === 'number' ? row.revision : undefined,
        updated_at: row.updated_at ? String(row.updated_at) : row.updatedAt ? String(row.updatedAt) : undefined,
      };
    });
  }
  if (Array.isArray(data.resources) || Array.isArray(data.records) || Array.isArray(data.workers)) return [];
  return [];
}

export function apiErrorMessage(payload: unknown, fallback: string): string {
  const root = asRecord(payload);
  if (typeof root.error === 'string') return root.error;
  const nested = asRecord(root.error);
  if (typeof nested.message === 'string') return nested.message;
  return fallback;
}
