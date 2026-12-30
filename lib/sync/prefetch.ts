import { channelForPath } from '@/lib/sync/channels';
import { prefetchForDeskPath } from '@/lib/portal/desk-comms';
import { withoutPrefetchSelf } from '@/lib/sync/poll';

const RELATED: Record<string, string[]> = {
  '/portal/domains': ['/api/portal/domains', '/api/cloud/dns'],
  '/portal/cloud/dns': ['/api/cloud/dns', '/api/portal/domains'],
  '/portal/cloud/tunnels': ['/api/cloud/tunnel', '/api/portal/tunnel-desk', '/api/portal/zero-trust'],
  '/portal/cloud/database': ['/api/cloud/managed-db'],
  '/portal/cloud/ai': ['/api/cloud/ai-gateway'],
  '/portal/zero-trust': ['/api/portal/zero-trust', '/api/cloud/tunnel', '/api/cloud/waf'],
  '/portal/app-access': ['/api/portal/zero-trust'],
  '/portal/cloud/waf': ['/api/cloud/waf', '/api/cloud/cdn', '/api/cloud/security'],
  '/portal/cloud/cdn': ['/api/cloud/cdn', '/api/cloud/waf'],
  '/portal/cloud/workers': ['/api/cloud/workers', '/api/cloud/kv', '/api/cloud/queues'],
  '/portal/cloud/queues': ['/api/cloud/queues', '/api/cloud/workers'],
  '/portal/cloud/storage': ['/api/cloud/storage'],
  '/portal/cloud/kv': ['/api/cloud/kv', '/api/cloud/workers'],
  '/portal/cloud/pages': ['/api/cloud/pages', '/api/cloud/dns'],
  '/portal/cloud/containers': ['/api/cloud/containers'],
  '/portal/cloud/onion': ['/api/cloud/onion'],
  '/portal/desk': ['/api/portal/catalog'],
  '/portal/hub': ['/api/portal/catalog'],
};

export function relatedApisForPath(pathname: string): string[] {
  const path = pathname.replace(/\/+$/, '') || '/portal';
  const exact = RELATED[path];
  if (exact) return withoutPrefetchSelf(exact);
  const prefix = Object.keys(RELATED)
    .sort((a, b) => b.length - a.length)
    .find((key) => path === key || path.startsWith(`${key}/`));
  if (prefix) return withoutPrefetchSelf(RELATED[prefix]);
  if (path.startsWith('/portal/desk/')) {
    const kind = path.slice('/portal/desk/'.length).split('/')[0];
    return [`/api/portal/catalog?kind=${encodeURIComponent(kind)}`];
  }
  const planned = prefetchForDeskPath(path);
  if (planned?.length) return withoutPrefetchSelf(planned);
  return ['/api/portal/notifications'];
}

export function prefetchPlan(pathname: string) {
  const apis = withoutPrefetchSelf(relatedApisForPath(pathname));
  return {
    channel: channelForPath(pathname),
    apis,
    anticipate: apis.slice(0, 3),
  };
}
