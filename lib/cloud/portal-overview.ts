/**
 * Signed-in /portal/cloud overview helpers.
 * Inventory counts and adapter status come from existing desk APIs.
 * This module never invents telemetry, fleet maps, or empty-as-zero errors.
 */

import { MAX_AI_KEYS } from '@/lib/ai/gatewayDesk';
import { ADAPTER_ABSENT as CDN_ADAPTER_ABSENT, MAX_POLICY_ROWS as MAX_CDN_POLICIES } from '@/lib/cdn/inventory';
import { MAX_WORKLOAD_ROWS } from '@/lib/containers/inventory';
import { DNS_RECORD_TYPES } from '@/lib/dns/records';
import { MAX_KEY_LENGTH, MAX_VALUE_BYTES } from '@/lib/kv/keys';
import { MAX_DATABASE_NAME } from '@/lib/managed-db/inventory';
import { MAX_DEPLOYMENTS } from '@/lib/pages/inventory';
import { BROKER_ABSENT, MAX_MAX_LENGTH } from '@/lib/queues/inventory';
import { MAX_OBJECT_BYTES } from '@/lib/storage/objectKeys';
import { MAX_SCRIPT_BYTES } from '@/lib/workers/inventory';
import { ADAPTER_ABSENT as WAF_ADAPTER_ABSENT, MAX_POLICY_ROWS as MAX_WAF_POLICIES } from '@/lib/waf/inventory';
import { adapterFromProbe as onionAdapterFromProbe, MAX_OPEN_MAPPINGS } from '@/lib/onion/inventory-shared';
import { USAGE_PRODUCT_CATALOG } from '@/lib/usage/explorer';

export const PORTAL_CLOUD_OVERVIEW_PATH = '/portal/cloud';
export const PORTAL_USAGE_PATH = '/portal/usage';
export const PORTAL_USAGE_API = '/api/portal/usage/explorer?days=30';

export const MAX_OBJECT_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));
export const SCRIPT_KB = Math.round(MAX_SCRIPT_BYTES / 1024);
export const KV_VALUE_KB = Math.round(MAX_VALUE_BYTES / 1024);

export type PortalCloudDeskId =
  | 'storage'
  | 'database'
  | 'dns'
  | 'kv'
  | 'workers'
  | 'pages'
  | 'queues'
  | 'tunnels'
  | 'containers'
  | 'cdn'
  | 'waf'
  | 'onion'
  | 'ai';

export type PortalCloudDesk = {
  id: PortalCloudDeskId;
  title: string;
  category: string;
  href: string;
  api: string;
  listKey: string;
  countNoun: string;
  inventory: string;
  limits: string;
  fallbackRuntimeTitle: string;
  fallbackRuntimeDetail: string;
};

export type DeskSnapshot =
  | {
      status: 'ok';
      count: number;
      extra: string | null;
      runtimeTitle: string;
      runtimeDetail: string;
    }
  | { status: 'error'; error: string };

export type UsageSnapshot =
  | {
      status: 'ok';
      recordCount: number;
      totalPaise: number;
      uninvoicedPaise: number;
      truncated: boolean;
      meteredLabels: string[];
      unmeteredLabels: string[];
    }
  | { status: 'error'; error: string };

export const PORTAL_CLOUD_DESKS: readonly PortalCloudDesk[] = [
  {
    id: 'storage',
    title: 'Object storage',
    category: 'Storage',
    href: '/portal/cloud/storage',
    api: '/api/cloud/storage',
    listKey: 'buckets',
    countNoun: 'buckets',
    inventory:
      'Account buckets and objects on this deployment. Bytes sit on the platform file store unless an object-store adapter is configured.',
    limits: `Max object ${MAX_OBJECT_MB} MB. Region names are inventory labels.`,
    fallbackRuntimeTitle: 'Platform file store',
    fallbackRuntimeDetail:
      'Object bytes stay on this deployment unless MINIO_ENDPOINT is set. A public replica map is unpublished.',
  },
  {
    id: 'database',
    title: 'Managed databases',
    category: 'Database',
    href: '/portal/cloud/database',
    api: '/api/cloud/managed-db',
    listKey: 'databases',
    countNoun: 'databases',
    inventory: `PostgreSQL 17 or MySQL 8 request rows. Name length up to ${MAX_DATABASE_NAME}. Host, port, and database name appear after they are recorded.`,
    limits: 'City names are inventory labels. SQL stays unattached until a PostgreSQL host and credentials are recorded.',
    fallbackRuntimeTitle: 'Managed database inventory',
    fallbackRuntimeDetail:
      'The query runner stays unattached until a PostgreSQL host and credentials are recorded. This desk stores request rows; it does not operate a live RDS or Cloud SQL fleet.',
  },
  {
    id: 'dns',
    title: 'Managed DNS',
    category: 'Network',
    href: '/portal/cloud/dns',
    api: '/api/cloud/dns',
    listKey: 'zones',
    countNoun: 'zones',
    inventory: `Zone and record inventory. Record types stored: ${DNS_RECORD_TYPES.join(', ')}.`,
    limits: 'Query latency, PoP count, and anycast DNS are unpublished.',
    fallbackRuntimeTitle: 'VaultDNS inventory',
    fallbackRuntimeDetail:
      'Public resolution follows registrar nameserver delegation and the configured DNS backend.',
  },
  {
    id: 'kv',
    title: 'VaultKV',
    category: 'Storage',
    href: '/portal/cloud/kv',
    api: '/api/cloud/kv',
    listKey: 'namespaces',
    countNoun: 'namespaces',
    inventory: 'Account namespaces and string keys for application config. Values live in platform inventory.',
    limits: `Keys up to ${MAX_KEY_LENGTH} characters. Values up to ${KV_VALUE_KB} KB. This is not edge KV.`,
    fallbackRuntimeTitle: 'Account key-value inventory',
    fallbackRuntimeDetail:
      'Namespaces and keys are stored for this signed-in account. This is inventory CRUD on the platform database, not a globally replicated edge KV.',
  },
  {
    id: 'workers',
    title: 'Workers',
    category: 'Compute',
    href: '/portal/cloud/workers',
    api: '/api/cloud/workers',
    listKey: 'workers',
    countNoun: 'workers',
    inventory: 'Worker name, planned route, and source stored for the signed-in account. Invoke URL is /w/<name>/.',
    limits: `Source up to ${SCRIPT_KB} KB. Latency and cold-start time are unpublished.`,
    fallbackRuntimeTitle: 'On-deployment worker invoke',
    fallbackRuntimeDetail:
      'Requests to /w/<name>/ run the stored script on this deployment. A loopback adapter is not a fleet.',
  },
  {
    id: 'pages',
    title: 'VaultPages',
    category: 'Compute',
    href: '/portal/cloud/pages',
    api: '/api/cloud/pages',
    listKey: 'projects',
    countNoun: 'projects',
    inventory: 'Project name, git remote, branch, build command, and optional hostname.',
    limits: `Up to ${MAX_DEPLOYMENTS} stored deployment rows per project when they exist.`,
    fallbackRuntimeTitle: 'Pages builder inventory',
    fallbackRuntimeDetail:
      'Project and deployment state answer at /p/<name>/. A builder runs only when that adapter is attached.',
  },
  {
    id: 'queues',
    title: 'VaultQueues',
    category: 'Compute',
    href: '/portal/cloud/queues',
    api: '/api/cloud/queues',
    listKey: 'queues',
    countNoun: 'queues',
    inventory: 'Queue names, optional max length, and an optional failed-queue name.',
    limits: `Max length, when set, is between 1 and ${MAX_MAX_LENGTH.toLocaleString('en-IN')}. Publish, consume, ack, and purge run on this deployment.`,
    fallbackRuntimeTitle: 'Platform queue store',
    fallbackRuntimeDetail: BROKER_ABSENT.detail,
  },
  {
    id: 'tunnels',
    title: 'VaultTunnels',
    category: 'Network',
    href: '/portal/cloud/tunnels',
    api: '/api/cloud/tunnel',
    listKey: 'tunnels',
    countNoun: 'tunnels',
    inventory: 'Named tunnel records and a hashed token. The token is shown once at create.',
    limits: 'Traffic moves after your connector registers with this ingress. This is not a live global tunnel map.',
    fallbackRuntimeTitle: 'Tunnel inventory',
    fallbackRuntimeDetail:
      'A hostname carries traffic only after your connector registers with this ingress.',
  },
  {
    id: 'containers',
    title: 'Containers',
    category: 'Compute',
    href: '/portal/cloud/containers',
    api: '/api/cloud/containers',
    listKey: 'namespaces',
    countNoun: 'namespaces',
    inventory: 'Namespace and workload names plus image references you store.',
    limits: `Up to ${MAX_WORKLOAD_ROWS} stored workload rows. Replica counts, CPU, and memory are unpublished.`,
    fallbackRuntimeTitle: 'Namespace inventory',
    fallbackRuntimeDetail:
      'Orchestrator status is reported on the desk. Scale, restart, and log tail stay unavailable until an orchestrator is attached.',
  },
  {
    id: 'cdn',
    title: 'CDN policy',
    category: 'Network',
    href: '/portal/cloud/cdn',
    api: '/api/cloud/cdn',
    listKey: 'policies',
    countNoun: 'policies',
    inventory: 'Policy names, domains, origins, and cache TTL for the signed-in account.',
    limits: `Up to ${MAX_CDN_POLICIES} policy rows. /c/<policy>/ caches the stored origin on this deployment. Hit rates stay unpublished.`,
    fallbackRuntimeTitle: CDN_ADAPTER_ABSENT.title,
    fallbackRuntimeDetail: CDN_ADAPTER_ABSENT.detail,
  },
  {
    id: 'waf',
    title: 'WAF policy',
    category: 'Security',
    href: '/portal/cloud/waf',
    api: '/api/cloud/waf',
    listKey: 'policies',
    countNoun: 'policies',
    inventory: 'Detect or block mode and ruleset metadata for the signed-in account.',
    limits: `Up to ${MAX_WAF_POLICIES} policy rows. Active policies inspect public /c/ and /w/ requests on this deployment.`,
    fallbackRuntimeTitle: WAF_ADAPTER_ABSENT.title,
    fallbackRuntimeDetail: WAF_ADAPTER_ABSENT.detail,
  },
  {
    id: 'onion',
    title: 'Onion hosting',
    category: 'Privacy',
    href: '/portal/cloud/onion',
    api: '/api/cloud/onion',
    listKey: 'services',
    countNoun: 'requests',
    inventory:
      'Staff-fulfilled onion hosting requests for this account. A .onion hostname appears only after it is recorded.',
    limits: `Up to ${MAX_OPEN_MAPPINGS} open mapping on Onion Hosting Starter. Live Tor reachability is not probed.`,
    fallbackRuntimeTitle: onionAdapterFromProbe({ configured: false, reachable: false }).title,
    fallbackRuntimeDetail: onionAdapterFromProbe({ configured: false, reachable: false }).detail,
  },
  {
    id: 'ai',
    title: 'AI Gateway',
    category: 'AI',
    href: '/portal/cloud/ai',
    api: '/api/cloud/ai-gateway',
    listKey: 'keys',
    countNoun: 'keys',
    inventory: `Account keys. The full secret is shown once. Up to ${MAX_AI_KEYS} keys.`,
    limits: 'Completions run on this deployment after a successful gateway probe. Cache-savings percentage is unpublished.',
    fallbackRuntimeTitle: 'LiteLLM is not configured',
    fallbackRuntimeDetail:
      'LiteLLM is optional and is not part of the default VaultHost stack. Completions stay closed until the gateway probe succeeds.',
  },
];

export const OVERVIEW_FORBIDDEN_CLAIMS: readonly RegExp[] = [
  /Serverless V8 isolates at the edge/i,
  /S3-compatible object storage\./i,
  /Zero-trust ingress without public IPs/i,
  /Managed \/ Edge SQL/i,
  /live global CDN/i,
  /Managed Kubernetes/i,
  /worldwide isolate/i,
  /we operate the Tor network/i,
  /anonymity SLA is live/i,
];

export function unwrapOkPayload(json: unknown): Record<string, unknown> | null {
  if (!json || typeof json !== 'object') return null;
  const body = json as Record<string, unknown>;
  if (body.success === false) return null;
  const data = body.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as Record<string, unknown>;
  }
  return body;
}

export function apiErrorMessage(json: unknown, fallback: string): string {
  if (!json || typeof json !== 'object') return fallback;
  const body = json as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}

function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readRuntime(payload: Record<string, unknown>, desk: PortalCloudDesk): { title: string; detail: string } {
  const backend = asRecord(payload.backend);
  const runtime = asRecord(payload.runtime);
  const adapter = asRecord(payload.adapter);
  const title =
    (typeof payload.adapterTitle === 'string' && payload.adapterTitle) ||
    (typeof backend?.title === 'string' && backend.title) ||
    (typeof runtime?.title === 'string' && runtime.title) ||
    (typeof adapter?.title === 'string' && adapter.title) ||
    desk.fallbackRuntimeTitle;
  const detail =
    (typeof payload.adapterDetail === 'string' && payload.adapterDetail) ||
    (typeof backend?.detail === 'string' && backend.detail) ||
    (typeof runtime?.detail === 'string' && runtime.detail) ||
    (typeof adapter?.detail === 'string' && adapter.detail) ||
    desk.fallbackRuntimeDetail;
  return { title, detail };
}

function extraFor(desk: PortalCloudDesk, payload: Record<string, unknown>, rows: unknown[]): string | null {
  if (desk.id === 'storage') {
    const stats = asRecord(payload.stats);
    const objects = Number(stats?.totalObjects);
    const sizeLabel = typeof stats?.totalSizeLabel === 'string' ? stats.totalSizeLabel : null;
    if (Number.isFinite(objects)) {
      return sizeLabel ? `${objects} objects · ${sizeLabel}` : `${objects} objects`;
    }
  }
  if (desk.id === 'kv') {
    const stats = asRecord(payload.stats);
    const keys = Number(stats?.totalKeys);
    if (Number.isFinite(keys)) return `${keys} keys`;
  }
  if (desk.id === 'dns') {
    const records = rows.reduce<number>((sum, row) => {
      const rec = asRecord(row);
      const n = Number(rec?.recordCount);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
    return `${records} stored records`;
  }
  if (desk.id === 'tunnels') {
    const stats = asRecord(payload.stats);
    const online = Number(stats?.online);
    if (Number.isFinite(online)) return `${online} reported online`;
  }
  if (desk.id === 'workers') {
    const stats = asRecord(payload.stats);
    const suspended = Number(stats?.suspended);
    if (Number.isFinite(suspended) && suspended > 0) return `${suspended} suspended`;
  }
  if (desk.id === 'database') {
    const stats = asRecord(payload.stats);
    const pending = Number(stats?.pending);
    if (Number.isFinite(pending) && pending > 0) return `${pending} still provisioning`;
  }
  if (desk.id === 'onion') {
    const stats = asRecord(payload.stats);
    const recorded = Number(stats?.hostnameRecorded);
    const pending = Number(stats?.pendingManual);
    const bits: string[] = [];
    if (Number.isFinite(recorded)) bits.push(`${recorded} hostnames recorded`);
    if (Number.isFinite(pending) && pending > 0) bits.push(`${pending} waiting for staff`);
    if (bits.length) return bits.join(' · ');
  }
  return rows.length === 0 ? 'Empty inventory' : null;
}

export function snapshotFromDeskPayload(
  desk: PortalCloudDesk,
  json: unknown,
  httpOk: boolean,
): DeskSnapshot {
  if (!httpOk) {
    return { status: 'error', error: apiErrorMessage(json, `${desk.title} could not be loaded.`) };
  }
  const payload = unwrapOkPayload(json);
  if (!payload) {
    return { status: 'error', error: `${desk.title} returned an unreadable payload.` };
  }
  if (desk.id === 'ai' && typeof payload.keysError === 'string' && payload.keysError) {
    return { status: 'error', error: payload.keysError };
  }
  const rows = asArray(payload[desk.listKey]);
  if (!rows) {
    return { status: 'error', error: `${desk.title} did not return an inventory list.` };
  }
  const runtime = readRuntime(payload, desk);
  return {
    status: 'ok',
    count: rows.length,
    extra: extraFor(desk, payload, rows),
    runtimeTitle: runtime.title,
    runtimeDetail: runtime.detail,
  };
}

export function snapshotFromUsagePayload(json: unknown, httpOk: boolean): UsageSnapshot {
  if (!httpOk) {
    return { status: 'error', error: apiErrorMessage(json, 'Usage could not be loaded.') };
  }
  const payload = unwrapOkPayload(json);
  if (!payload) {
    return { status: 'error', error: 'Usage returned an unreadable payload.' };
  }
  const recordCount = Number(payload.record_count);
  const totalPaise = Number(payload.total_paise);
  const uninvoicedPaise = Number(payload.uninvoiced_paise);
  if (!Number.isFinite(recordCount) || !Number.isFinite(totalPaise)) {
    return { status: 'error', error: 'Usage totals were missing. Nothing was invented.' };
  }
  const metered = USAGE_PRODUCT_CATALOG.filter((entry) => entry.coverage === 'metered').map((entry) => entry.label);
  const unmetered = USAGE_PRODUCT_CATALOG.filter((entry) => entry.coverage === 'unmetered').map(
    (entry) => entry.label,
  );
  return {
    status: 'ok',
    recordCount,
    totalPaise,
    uninvoicedPaise: Number.isFinite(uninvoicedPaise) ? uninvoicedPaise : 0,
    truncated: Boolean(payload.truncated),
    meteredLabels: metered,
    unmeteredLabels: unmetered,
  };
}

export function overviewCopyBlob(): string {
  return [
    ...PORTAL_CLOUD_DESKS.flatMap((desk) => [
      desk.title,
      desk.inventory,
      desk.limits,
      desk.fallbackRuntimeTitle,
      desk.fallbackRuntimeDetail,
    ]),
  ].join('\n');
}
