/**
 * Staff VaultQueues operator helpers — inventory mapping only.
 * Never dumps message payloads, invents exactly-once delivery, or claims a live queue fleet.
 */

import {
  QUEUE_MESSAGE_TABLE,
  inventoryStatus,
  inventoryStatusLabel,
  isUuid,
  recordedBrokerName,
  type QueueInventoryStatus,
} from '@/lib/queues/inventory';

export type QueueBrokerProbe = {
  configured: boolean;
  reachable: boolean;
  loopback: boolean;
};

export type AdminQueue = {
  id: string;
  name: string;
  durable: boolean;
  maxLength: number | null;
  deadLetterQueue: string | null;
  vhost: string | null;
  brokerName: string | null;
  status: QueueInventoryStatus;
  inventoryStatusLabel: string;
  runtimeStatusLabel: string;
  brokerProbeLabel: string;
  createdAt: string;
  tenantId: string;
  ownerEmail: string;
  messageCount: number | null;
  lastMessageAt: string | null;
  messagesAvailable: null;
  messagesInFlight: null;
  consumerLag: null;
  throughput: null;
  exactlyOnce: null;
};

export type AdminQueueMessageMeta = {
  id: string;
  createdAt: string;
};

type QueueRow = {
  id?: unknown;
  user_id?: unknown;
  tenant_id?: unknown;
  name?: unknown;
  vhost?: unknown;
  durable?: unknown;
  max_length?: unknown;
  dlx_name?: unknown;
  rabbitmq_queue_name?: unknown;
  status?: unknown;
  created_at?: unknown;
  [key: string]: unknown;
};

type MessageMetaRow = {
  id?: unknown;
  queue_id?: unknown;
  created_at?: unknown;
  [key: string]: unknown;
};

const SECRET_KEYS = /secret|password|token|credential|access_key|api_key|hash|body|payload/i;

/** Explicit staff columns. Message bodies and credential-like fields stay out. */
export const QUEUE_STAFF_SELECT =
  'id, user_id, tenant_id, name, vhost, durable, max_length, dlx_name, rabbitmq_queue_name, status, created_at';

/** List/detail metadata only. Payloads stay off the staff desk. */
export const QUEUE_MESSAGE_META_SELECT = 'id, queue_id, user_id, created_at';

export const QUEUES_INVENTORY_LIMIT = 200;
export const QUEUE_MESSAGE_SCAN_LIMIT = 2000;
export const QUEUE_MESSAGE_DETAIL_LIMIT = 50;
export { QUEUE_MESSAGE_TABLE };

export function stripQueueSecrets<T extends Record<string, unknown>>(row: T): T {
  const out = { ...row };
  for (const key of Object.keys(out)) {
    if (SECRET_KEYS.test(key)) delete out[key];
  }
  return out;
}

export function ownerLookupId(row: { user_id?: unknown; tenant_id?: unknown }): string {
  const userId = String(row.user_id || '').trim();
  if (userId) return userId;
  const tenantId = String(row.tenant_id || '').trim();
  return isUuid(tenantId) ? tenantId : '';
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0';
}

export function queueBrokerBaseUrl(env: Record<string, string | undefined> = process.env): string {
  return String(env.RABBITMQ_MANAGEMENT_URL || '').trim();
}

export function queueBrokerConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(queueBrokerBaseUrl(env) || String(env.RABBITMQ_URL || '').trim());
}

export function isLoopbackBrokerUrl(url: string): boolean {
  const raw = url.trim();
  if (!raw) return false;
  try {
    const normalized = raw.replace(/^amqp(s)?:/i, 'http:');
    return isLoopbackHost(new URL(normalized.includes('://') ? normalized : `http://${normalized}`).hostname);
  } catch {
    return /localhost|127\.0\.0\.1|\[::1\]/i.test(raw);
  }
}

export async function probeQueueBroker(
  env: Record<string, string | undefined> = process.env,
): Promise<QueueBrokerProbe> {
  const management = queueBrokerBaseUrl(env);
  const amqp = String(env.RABBITMQ_URL || '').trim();
  if (!management && !amqp) return { configured: false, reachable: false, loopback: false };
  const loopback = isLoopbackBrokerUrl(management || amqp);
  if (!management) return { configured: true, reachable: false, loopback };

  const username = String(env.RABBITMQ_USERNAME || '').trim();
  const password = String(env.RABBITMQ_PASSWORD || '').trim();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (username && password) {
    headers.Authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  }

  const root = management.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(`${root}/api/overview`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (res.ok) return { configured: true, reachable: true, loopback };
    const fallback = await fetch(`${root}/api/healthchecks/node`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    return { configured: true, reachable: fallback.ok, loopback };
  } catch {
    return { configured: true, reachable: false, loopback };
  } finally {
    clearTimeout(timer);
  }
}

export function brokerProbeLabel(probe: QueueBrokerProbe): string {
  if (probe.configured && probe.reachable && probe.loopback) return 'Loopback broker answered';
  if (probe.configured && probe.reachable) return 'Broker probe answered';
  if (probe.configured && !probe.reachable) return 'Broker configured, not reachable';
  return 'Broker not attached';
}

export function staffRuntimeStatusLabel(probe: QueueBrokerProbe, status: QueueInventoryStatus): string {
  if (status === 'deleted') return 'Deleted in inventory';
  if (status === 'paused') return 'Paused in inventory';
  return brokerProbeLabel(probe);
}

export function staffQueuesBackendCopy(probe: QueueBrokerProbe) {
  if (probe.configured && probe.reachable && probe.loopback) {
    return {
      configured: true,
      reachable: true,
      loopback: true,
      fleet: false as const,
      exactlyOnce: false as const,
      title: 'Loopback queue broker answered',
      detail:
        'Staff inventory lists stored customer queues across accounts. A loopback broker is a local adapter, not a live queue fleet. This desk does not publish, consume, or purge, and it does not claim exactly-once delivery.',
    };
  }
  if (probe.configured && probe.reachable) {
    return {
      configured: true,
      reachable: true,
      loopback: false,
      fleet: false as const,
      exactlyOnce: false as const,
      title: 'Configured queue broker answered a probe',
      detail:
        'Inventory belongs to customer accounts. The broker health check succeeded. That does not prove delivery, consumer lag, or exactly-once semantics. Publish, consume, and purge stay unavailable on this staff desk.',
    };
  }
  if (probe.configured && !probe.reachable) {
    return {
      configured: true,
      reachable: false,
      loopback: probe.loopback,
      fleet: false as const,
      exactlyOnce: false as const,
      title: 'Queue broker is configured but not reachable',
      detail:
        'Stored queue rows can still be listed. Runtime stays unconfirmed until the broker health endpoint answers. A recorded queue name is not a live delivery path.',
    };
  }
  return {
    configured: false,
    reachable: false,
    loopback: false,
    fleet: false as const,
    exactlyOnce: false as const,
    title: 'Queue broker is not attached',
    detail:
      'Recorded queues are inventory only. Message counts from a broker, consumer lag, and throughput are not published. Publish, consume, and purge stay unavailable until a real broker adapter exists. This desk does not invent exactly-once delivery or a live queue fleet.',
  };
}

export function queuesInventoryEmptyCopy(loadFailed: boolean) {
  if (loadFailed) {
    return {
      title: 'Inventory unavailable',
      hint: 'Retry after the database is reachable. A failed load is not an empty catalog.',
    };
  }
  return {
    title: 'No queues',
    hint: 'Empty is correct — nothing is simulated.',
  };
}

export function staffMessagesCopy(available: boolean, rowCount: number) {
  if (available && rowCount > 0) {
    return {
      available: true,
      title: 'Stored message rows',
      detail:
        'These rows are inventory metadata for this customer queue. Payloads stay off this desk. Stored rows are not proof of a live broker, delivery, or consumer lag.',
    };
  }
  if (available) {
    return {
      available: true,
      title: 'No stored messages',
      detail:
        'The message table is reachable and this queue has no rows. Delivery and lag are still not published from this staff desk.',
    };
  }
  return {
    available: false,
    title: 'No message rows on this desk',
    detail:
      'Stored message metadata could not be read, or the message table is absent. The desk does not invent messages, payloads, or lag.',
  };
}

export function mapAdminQueue(
  row: QueueRow,
  probe: QueueBrokerProbe,
  ownerEmail: string,
  messageCount: number | null = null,
  lastMessageAt: string | null = null,
): AdminQueue {
  const status = inventoryStatus(row.status);
  const brokerName = recordedBrokerName(row.rabbitmq_queue_name);
  const maxLength = Number(row.max_length);
  const tenantId = String(row.user_id || row.tenant_id || '');
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    durable: row.durable !== false && row.durable !== 'false',
    maxLength: Number.isFinite(maxLength) && maxLength > 0 ? maxLength : null,
    deadLetterQueue: row.dlx_name ? String(row.dlx_name) : null,
    vhost: row.vhost ? String(row.vhost) : null,
    brokerName,
    status,
    inventoryStatusLabel: inventoryStatusLabel(status, brokerName),
    runtimeStatusLabel: staffRuntimeStatusLabel(probe, status),
    brokerProbeLabel: brokerProbeLabel(probe),
    createdAt: row.created_at ? String(row.created_at) : '',
    tenantId,
    ownerEmail: ownerEmail || '',
    messageCount,
    lastMessageAt,
    messagesAvailable: null,
    messagesInFlight: null,
    consumerLag: null,
    throughput: null,
    exactlyOnce: null,
  };
}

export function mapAdminMessageMeta(row: MessageMetaRow): AdminQueueMessageMeta {
  return {
    id: String(row.id || ''),
    createdAt: row.created_at ? String(row.created_at) : '',
  };
}

export function queueMatchesQuery(queue: AdminQueue, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const hay = [
    queue.name,
    queue.id,
    queue.tenantId,
    queue.ownerEmail,
    queue.deadLetterQueue || '',
    queue.status,
    queue.inventoryStatusLabel,
    queue.brokerProbeLabel,
    queue.maxLength == null ? '' : String(queue.maxLength),
    queue.vhost || '',
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export function summarizeQueues(queues: AdminQueue[]) {
  const counted = queues.filter((item) => item.messageCount != null);
  return {
    queues: queues.length,
    recorded: queues.filter((item) => item.status === 'active').length,
    paused: queues.filter((item) => item.status === 'paused').length,
    storedMessages: counted.length ? counted.reduce((sum, item) => sum + (item.messageCount || 0), 0) : null,
  };
}

export function aggregateMessageStats(
  rows: Array<{ queue_id?: unknown; created_at?: unknown; [key: string]: unknown }>,
): Map<string, { messageCount: number; lastMessageAt: string }> {
  const counts = new Map<string, { messageCount: number; lastMessageAt: string }>();
  for (const row of rows) {
    const queueId = String(row.queue_id || '');
    if (!queueId) continue;
    const stamp = row.created_at ? String(row.created_at) : '';
    const current = counts.get(queueId) || { messageCount: 0, lastMessageAt: '' };
    current.messageCount += 1;
    if (stamp && stamp > current.lastMessageAt) current.lastMessageAt = stamp;
    counts.set(queueId, current);
  }
  return counts;
}

export function staffSafeQueueRow(row: Record<string, unknown>): Record<string, unknown> {
  const cleaned = stripQueueSecrets(row);
  delete cleaned.body;
  delete cleaned.payload;
  return cleaned;
}

export function adminApiError(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') return fallback;
  const body = payload as { error?: string | { message?: string } };
  if (typeof body.error === 'string' && body.error.trim()) return body.error;
  if (body.error && typeof body.error === 'object' && body.error.message) return body.error.message;
  return fallback;
}
