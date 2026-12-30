import { createDomainEvent, type DomainEventEnvelope } from '@vaulthost/contracts';

export const DESK_CHANNELS = [
  'cloud.workers',
  'cloud.queues',
  'cloud.storage',
  'cloud.cdn',
  'cloud.waf',
  'cloud.pages',
  'cloud.containers',
  'cloud.onion',
  'cloud.tunnels',
  'cloud.kv',
  'cloud.dns',
  'cloud.database',
  'cloud.ai',
  'cloud.automation',
  'cloud.vps',
  'portal.domains',
  'portal.zero_trust',
  'portal.email',
  'portal.support',
  'portal.catalog',
  'portal.tunnel_desk',
  'runtime.workers',
  'runtime.cdn',
  'runtime.pages',
  'runtime.storage',
  'runtime.tunnels',
  'billing.order',
  'sale.quote',
  'ops.ticket',
  'res.users',
] as const;

export type DeskChannel = (typeof DESK_CHANNELS)[number] | string;

export type DeskEventInput = {
  channel: DeskChannel;
  eventType: string;
  userId?: string | null;
  recordId?: string | null;
  modelId?: string | null;
  audience?: 'staff' | 'user' | 'reseller';
  payload?: Record<string, unknown>;
  correlationId?: string;
};

export function deskEnvelope(input: DeskEventInput): DomainEventEnvelope {
  return createDomainEvent({
    type: input.eventType,
    tenantId: String(input.userId || 'system'),
    correlationId: input.correlationId,
    payload: {
      channel: input.channel,
      recordId: input.recordId || null,
      modelId: input.modelId || null,
      ...(input.payload || {}),
      userId: input.userId || null,
    },
  });
}

export function isRuntimeEvent(eventType: string): boolean {
  return eventType.startsWith('runtime.');
}

export function deskHref(channel: string): string {
  if (channel.startsWith('cloud.workers') || channel.startsWith('runtime.workers')) return '/portal/cloud/workers';
  if (channel.startsWith('cloud.queues')) return '/portal/cloud/queues';
  if (channel.startsWith('cloud.storage') || channel.startsWith('runtime.storage')) return '/portal/cloud/storage';
  if (channel.startsWith('cloud.cdn') || channel.startsWith('runtime.cdn')) return '/portal/cloud/cdn';
  if (channel.startsWith('cloud.waf')) return '/portal/cloud/waf';
  if (channel.startsWith('cloud.pages') || channel.startsWith('runtime.pages')) return '/portal/cloud/pages';
  if (channel.startsWith('cloud.containers')) return '/portal/cloud/containers';
  if (channel.startsWith('cloud.onion')) return '/portal/cloud/onion';
  if (channel.startsWith('cloud.tunnels') || channel.startsWith('runtime.tunnels') || channel.startsWith('portal.tunnel')) {
    return '/portal/cloud/tunnels';
  }
  if (channel.startsWith('cloud.kv')) return '/portal/cloud/kv';
  if (channel.startsWith('cloud.dns') || channel.startsWith('portal.domains')) return '/portal/domains';
  if (channel.startsWith('cloud.database')) return '/portal/cloud/database';
  if (channel.startsWith('cloud.ai')) return '/portal/cloud/ai';
  if (channel.startsWith('portal.zero_trust')) return '/portal/zero-trust';
  if (channel.startsWith('portal.email')) return '/portal/email';
  if (channel.startsWith('portal.support')) return '/portal/support';
  return '/portal/console';
}
