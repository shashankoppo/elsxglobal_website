import { CATALOG_SERVICES, catalogServiceById } from '@/lib/portal/service-catalog';

export const SYNC_CHANNELS = [
  'portal.domains',
  'cloud.dns',
  'cloud.tunnels',
  'cloud.database',
  'cloud.ai',
  'portal.zero_trust',
  'cloud.waf',
  'cloud.cdn',
  'cloud.workers',
  'cloud.queues',
  'cloud.storage',
  'cloud.kv',
  'cloud.pages',
  'cloud.containers',
  'cloud.onion',
  'portal.catalog',
  'portal.email',
  'portal.support',
  'runtime.workers',
  'runtime.cdn',
  'runtime.pages',
  'runtime.storage',
  'runtime.tunnels',
] as const;

const RUNTIME_ALIAS_DESK: Record<string, string> = {
  workers: 'workers',
  cdn: 'cache',
  pages: 'pages',
  storage: 'object-storage',
  tunnels: 'tunnels',
};

/** Interim aliases while a catalog href is still shared or a legacy path is in use. */
const PATH_DESK_ALIASES: Array<{ path: string; deskId: string }> = [
  { path: '/portal/account/api-tokens', deskId: 'api-tokens' },
  { path: '/portal/profile/api-tokens', deskId: 'api-tokens' },
  { path: '/portal/account/audit-log', deskId: 'audit-log' },
  { path: '/portal/account/preferences', deskId: 'preferences' },
  { path: '/portal/account/configurations', deskId: 'ent-config' },
  { path: '/portal/account/members', deskId: 'members' },
  { path: '/portal/account/profile', deskId: 'profile' },
  { path: '/portal/account/access-settings', deskId: 'access-settings' },
  { path: '/portal/account/access', deskId: 'access-settings' },
  { path: '/portal/email', deskId: 'email-routing' },
  { path: '/portal/cloud/tunnels', deskId: 'tunnels' },
  { path: '/portal/profile', deskId: 'profile' },
];

/** Domain zone leaves open another catalog desk while the URL stays under /portal/domains. */
const ZONE_LEAF_DESK: Record<string, string> = {
  dns: 'dns',
  ssl: 'ssl',
  security: 'waf',
  waf: 'waf',
  speed: 'speed',
  caching: 'cache',
  rules: 'cache-rules',
  network: 'tunnels',
  traffic: 'load-balancing',
  analytics: 'analytics',
};

const SHARED_HREF_DEFAULT: Record<string, string> = {
  '/portal/email': 'email-routing',
  '/portal/cloud/tunnels': 'tunnels',
  '/portal/profile': 'profile',
};

export function deskChannel(deskId: string): string {
  return `desk.${deskId}`;
}

export function isDeskChannel(channel: string): boolean {
  return /^desk\.[a-z0-9-]+(?:\.[a-z0-9._-]+)?$/i.test(channel);
}

export function isAllowedSyncChannel(channel: string): boolean {
  if (!channel || channel === '*') return true;
  if (isDeskChannel(channel) || channel === 'desk' || channel.startsWith('desk.')) return true;
  if ((SYNC_CHANNELS as readonly string[]).includes(channel)) return true;
  if (channel.startsWith('runtime.')) return true;
  return SYNC_CHANNELS.some((known) => channel.startsWith(`${known}.`));
}

function normalizePath(pathname: string): string {
  const raw = String(pathname || '').split('?')[0].split('#')[0];
  return raw.replace(/\/+$/, '') || '/portal';
}

function hrefOf(href: string): string {
  return href.replace(/\/+$/, '') || '/portal';
}

function pathMatchesHref(path: string, href: string): boolean {
  if (href === '/portal') {
    return path === '/portal' || path === '/portal/dashboard' || path.startsWith('/portal/dashboard/');
  }
  return path === href || path.startsWith(`${href}/`);
}

function aliasDeskId(path: string): string | null {
  const ranked = PATH_DESK_ALIASES.slice().sort((a, b) => b.path.length - a.path.length);
  for (const alias of ranked) {
    if (path === alias.path || path.startsWith(`${alias.path}/`)) {
      if (alias.deskId === 'profile' && (path === '/portal/profile/api-tokens' || path.startsWith('/portal/profile/api-tokens/'))) {
        continue;
      }
      if (catalogServiceById(alias.deskId)) return alias.deskId;
    }
  }
  return null;
}

export function deskIdForPath(pathname: string): string | null {
  const path = normalizePath(pathname);

  if (path.startsWith('/portal/desk/')) {
    const id = path.slice('/portal/desk/'.length).split('/')[0];
    if (id && catalogServiceById(id)) return id;
  }

  if (
    path === '/portal/account/api-tokens' ||
    path.startsWith('/portal/account/api-tokens/') ||
    path === '/portal/profile/api-tokens' ||
    path.startsWith('/portal/profile/api-tokens/')
  ) {
    return 'api-tokens';
  }

  if (path.startsWith('/portal/domains/zone/')) {
    const leaf = path.slice('/portal/domains/zone/'.length).split('/')[0];
    const zoneDesk = ZONE_LEAF_DESK[leaf];
    if (zoneDesk && catalogServiceById(zoneDesk)) return zoneDesk;
  }

  const aliased = aliasDeskId(path);
  if (aliased) return aliased;

  const catalogMatches = CATALOG_SERVICES.filter((service) => pathMatchesHref(path, hrefOf(service.href))).sort(
    (a, b) => hrefOf(b.href).length - hrefOf(a.href).length
  );
  if (catalogMatches.length) {
    const longest = hrefOf(catalogMatches[0].href).length;
    const specific = catalogMatches.filter((service) => hrefOf(service.href).length === longest);
    if (specific.length === 1) return specific[0].id;
    const sharedHref = hrefOf(specific[0].href);
    const preferred = SHARED_HREF_DEFAULT[sharedHref];
    if (preferred && specific.some((service) => service.id === preferred)) return preferred;
    return specific[0].id;
  }

  return null;
}

export function channelForPath(pathname: string): string {
  const deskId = deskIdForPath(pathname);
  if (deskId) return deskChannel(deskId);

  const path = normalizePath(pathname);
  if (path.startsWith('/portal/cloud/onion')) return 'cloud.onion';
  if (path.startsWith('/portal/support')) return 'portal.support';
  return 'portal.catalog';
}

function deskIdFromChannel(channel: string): string | null {
  if (!channel.startsWith('desk.')) return null;
  const id = channel.slice('desk.'.length).split('.')[0];
  return id || null;
}

function runtimeDeskId(channel: string): string | null {
  if (!channel.startsWith('runtime.')) return null;
  const product = channel.slice('runtime.'.length).split('.')[0];
  return RUNTIME_ALIAS_DESK[product] || product || null;
}

export function pathMatchesChannel(pathname: string, channel: string): boolean {
  const current = channelForPath(pathname);
  if (!channel) return false;
  if (channel === current || channel.startsWith(`${current}.`)) return true;

  const currentDesk = deskIdFromChannel(current) || deskIdForPath(pathname);
  const eventDesk = deskIdFromChannel(channel);
  if (currentDesk && eventDesk && currentDesk === eventDesk) return true;

  const aliasDesk = runtimeDeskId(channel);
  if (currentDesk && aliasDesk && currentDesk === aliasDesk) return true;

  if (channel.startsWith('portal.catalog')) {
    return pathname.startsWith('/portal/desk') || pathname.startsWith('/portal/hub');
  }
  return false;
}
