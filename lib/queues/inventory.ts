import { getActivePlans, type PlanDefinition } from '@/lib/platform/plan-registry';

export const MIN_QUEUE_NAME = 2;
export const MAX_QUEUE_NAME = 63;
export const MIN_MAX_LENGTH = 1;
export const MAX_MAX_LENGTH = 1_000_000;
export const MAX_MESSAGE_ROWS = 50;
export const MESSAGE_PREVIEW_CHARS = 160;
export const QUEUE_MESSAGE_TABLE = 'cloud_queue_messages';

export const QUEUE_STATUSES = ['active', 'paused', 'deleted'] as const;
export type QueueInventoryStatus = (typeof QUEUE_STATUSES)[number];

const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const BROKER_ABSENT = {
  configured: false,
  reachable: false,
  available: false,
  title: 'Queue broker is not attached',
  detail:
    'Queue names are stored for this signed-in account. There is no live broker on this desk. Message counts, consumer lag, and throughput are not published. Publish, consume, and purge stay unavailable.',
} as const;

export const MESSAGES_ABSENT = {
  available: false,
  title: 'No message rows on this desk',
  detail:
    'This desk lists stored message rows only when they exist for the signed-in account. No broker is attached, so messages are not delivered and lag is not measured.',
} as const;

export type QueueCatalogPlan = {
  id: string;
  name: string;
  tier: string;
  monthlyPaise: number;
  features: string[];
};

export type QueueMessageRow = {
  id: string;
  preview: string;
  createdAt: string;
};

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function sanitizeQueueName(raw: unknown): string | null {
  const input = String(raw || '').trim();
  if (!input || input.includes('..') || /[\\/]/.test(input)) return null;
  const name = input
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < MIN_QUEUE_NAME || name.length > MAX_QUEUE_NAME) return null;
  if (!NAME_RE.test(name)) return null;
  return name;
}

export function sanitizeDeadLetterName(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  return sanitizeQueueName(raw);
}

export function sanitizeDurable(raw: unknown): boolean {
  if (raw === false || raw === 'false' || raw === 0 || raw === '0') return false;
  return true;
}

export function sanitizeMaxLength(raw: unknown): number | null | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value)) return null;
  const length = Math.floor(value);
  if (length < MIN_MAX_LENGTH || length > MAX_MAX_LENGTH) return null;
  return length;
}

export function recordedBrokerName(raw: unknown): string | null {
  const name = String(raw || '').trim();
  if (!name) return null;
  if (name.includes('://') || name.includes('@') || /\s/.test(name)) return null;
  return name.slice(0, 128);
}

export function inventoryStatus(raw: unknown): QueueInventoryStatus {
  const value = String(raw || 'active').toLowerCase();
  if (value === 'paused') return 'paused';
  if (value === 'deleted') return 'deleted';
  return 'active';
}

export function inventoryStatusLabel(status: QueueInventoryStatus, brokerName: string | null): string {
  if (status === 'paused') return 'Paused in inventory';
  if (status === 'deleted') return 'Deleted';
  if (brokerName) return 'Broker name recorded';
  return 'Inventory recorded';
}

export function runtimeStatusLabel(live = false): string {
  return live ? 'Broker answered a health probe' : 'Broker not attached';
}

export function liveBrokerCopy(reachable: boolean) {
  if (!reachable) return { ...BROKER_ABSENT };
  return {
    configured: true,
    reachable: true,
    available: true,
    title: 'Queue broker answered',
    detail:
      'A configured broker answered a health probe. This desk still does not claim SQS or Cloudflare Queues parity.',
  };
}

export function messagePreview(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : raw == null ? '' : JSON.stringify(raw);
  if (text.length <= MESSAGE_PREVIEW_CHARS) return text;
  return `${text.slice(0, MESSAGE_PREVIEW_CHARS)}…`;
}

export function catalogPlans(): QueueCatalogPlan[] {
  return getActivePlans('queues').map((plan: PlanDefinition) => ({
    id: plan.id,
    name: plan.name,
    tier: plan.tier,
    monthlyPaise: plan.price_monthly_paise,
    features: plan.features.filter((feature) => !/100K messages|dead-letter|delay delivery|exactly-once/i.test(feature)),
  }));
}

export function backendCopy() {
  return {
    ...BROKER_ABSENT,
    title: 'Queue inventory',
    detail: BROKER_ABSENT.detail,
  };
}

export function messagesCopy(available: boolean, rowCount: number) {
  if (available && rowCount > 0) {
    return {
      available: true,
      title: 'Stored message rows',
      detail: 'These rows are inventory records for this account. They are not proof of a live broker, delivery, or consumer lag.',
    };
  }
  if (available) {
    return {
      available: true,
      title: 'No stored messages',
      detail: 'The message table is reachable and this queue has no rows. Delivery and lag are still not published because no broker is attached.',
    };
  }
  return { ...MESSAGES_ABSENT };
}
