import { catalogServiceById, CATALOG_SERVICES } from '@/lib/portal/service-catalog';

export type RecentEventLike = {
  kind?: string | null;
  channel?: string | null;
  record_id?: string | null;
  resource_id?: string | null;
};

const CHANNEL_HREF: Record<string, string> = {
  'cloud.dns': '/portal/cloud/dns',
  'cloud.workers': '/portal/cloud/workers',
  'cloud.pages': '/portal/cloud/pages',
  'cloud.queues': '/portal/cloud/queues',
  'cloud.containers': '/portal/cloud/containers',
  'cloud.storage': '/portal/cloud/storage',
  'cloud.kv': '/portal/cloud/kv',
  'cloud.database': '/portal/cloud/database',
  'cloud.tunnels': '/portal/cloud/tunnels',
  'cloud.waf': '/portal/cloud/waf',
  'cloud.cdn': '/portal/cloud/cdn',
  'cloud.ai': '/portal/cloud/ai',
  'portal.email': '/portal/email-service',
  'portal.catalog': '/portal/recent',
  'billing.order': '/portal/billing',
  'ops.ticket': '/portal/support',
};

function deskIdFromChannel(channel: string): string {
  return channel.replace(/^desk\./, '').replace(/^cloud\./, '').replace(/^portal\./, '');
}

export function recentEventHref(event: RecentEventLike): string | null {
  const kind = String(event.kind || '').trim();
  if (kind) {
    const service = catalogServiceById(kind);
    if (service?.href) return service.href;
  }
  const channel = String(event.channel || '').trim();
  if (channel && CHANNEL_HREF[channel]) return CHANNEL_HREF[channel];
  if (channel) {
    const deskId = deskIdFromChannel(channel);
    const service = catalogServiceById(deskId) || CATALOG_SERVICES.find((item) => item.id === deskId);
    if (service?.href) return service.href;
  }
  return null;
}

export function recentEventActor(event: {
  actor?: string | null;
  actor_user_id?: string | null;
  user_id?: string | null;
}): string {
  const named = String(event.actor || '').trim();
  if (named) return named;
  const id = String(event.actor_user_id || event.user_id || '').trim();
  if (!id) return '—';
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}
