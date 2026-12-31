import type { CatalogGroupId, CatalogService } from '@/lib/portal/service-catalog';

export type CatalogLeaf = {
  id: string;
  label: string;
  href: string;
  action: string;
};

type LeafDef = { id: string; label: string; action: string };

const FAMILY_LEAVES: Record<string, LeafDef[]> = {
  compute: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'bindings', label: 'Bindings', action: 'bind' },
    { id: 'triggers', label: 'Triggers', action: 'trigger' },
    { id: 'deployments', label: 'Deployments', action: 'deploy' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  storage: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'objects', label: 'Objects', action: 'put_state' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  database: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  security: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'rules', label: 'Rules', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  zeroTrust: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'rule' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  networking: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'routes', label: 'Routes', action: 'rule' },
    { id: 'health', label: 'Health', action: 'health_check' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  delivery: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'rules', label: 'Rules', action: 'rule' },
    { id: 'purge', label: 'Purge', action: 'purge' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  observability: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'alerts', label: 'Alerts', action: 'rule' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  default: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
};

const DESK_LEAVES: Record<string, LeafDef[]> = {
  workers: FAMILY_LEAVES.compute,
  pages: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'deployments', label: 'Deployments', action: 'deploy' },
    { id: 'domains', label: 'Custom domains', action: 'attach_hostname' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'durable-objects': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'classes', label: 'Classes', action: 'list' },
    { id: 'objects', label: 'Objects', action: 'put_state' },
    { id: 'storage', label: 'Storage', action: 'put_state' },
    { id: 'alarms', label: 'Alarms', action: 'trigger' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  queues: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'messages', label: 'Messages', action: 'list' },
    { id: 'consumers', label: 'Consumers', action: 'bind' },
    { id: 'dead-letter', label: 'Dead letter', action: 'settings' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  workflows: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'definitions', label: 'Definitions', action: 'settings' },
    { id: 'instances', label: 'Instances', action: 'run' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  containers: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'workloads', label: 'Workloads', action: 'deploy' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'browser-run': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'sessions', label: 'Sessions', action: 'run' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  sandboxes: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'runtimes', label: 'Runtimes', action: 'deploy' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ai-gateway': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'keys', label: 'Keys', action: 'settings' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'workers-ai': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'models', label: 'Models', action: 'list' },
    { id: 'playground', label: 'Playground', action: 'run' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ai-search': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'indexes', label: 'Indexes', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  vectorize: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'indexes', label: 'Indexes', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  agents: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'tools', label: 'Tools', action: 'bind' },
    { id: 'sessions', label: 'Sessions', action: 'run' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  waf: FAMILY_LEAVES.security,
  ddos: FAMILY_LEAVES.security,
  bots: FAMILY_LEAVES.security,
  turnstile: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'widgets', label: 'Widgets', action: 'list' },
    { id: 'analytics', label: 'Analytics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  ssl: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'certificates', label: 'Certificates', action: 'list' },
    { id: 'hosts', label: 'Hostnames', action: 'attach_hostname' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'page-shield': FAMILY_LEAVES.security,
  'api-shield': FAMILY_LEAVES.security,
  'rate-limiting': FAMILY_LEAVES.security,
  'security-center': FAMILY_LEAVES.security,
  gateway: FAMILY_LEAVES.zeroTrust,
  access: FAMILY_LEAVES.zeroTrust,
  tunnels: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'connectors', label: 'Connectors', action: 'health_check' },
    { id: 'routes', label: 'Routes', action: 'rule' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'load-balancing': FAMILY_LEAVES.networking,
  spectrum: FAMILY_LEAVES.networking,
  wan: FAMILY_LEAVES.networking,
  'network-routes': FAMILY_LEAVES.networking,
  cache: FAMILY_LEAVES.delivery,
  'cache-rules': FAMILY_LEAVES.delivery,
  'waiting-room': FAMILY_LEAVES.delivery,
  overview: FAMILY_LEAVES.default,
  recent: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'obs-overview': FAMILY_LEAVES.observability,
  'email-service': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'mailboxes', label: 'Mailboxes', action: 'list' },
    { id: 'sends', label: 'Sends', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  connectors: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'check-in', label: 'Check-in', action: 'health_check' },
    { id: 'health', label: 'Health', action: 'health_check' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'api-tokens': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
};

function familyFor(group: CatalogGroupId): string {
  if (group === 'compute' || group === 'ai' || group === 'images') return 'compute';
  if (group === 'storage') return 'storage';
  if (group === 'database') return 'database';
  if (group === 'security' || group === 'abuse' || group === 'threat') return 'security';
  if (group === 'zeroTrust') return 'zeroTrust';
  if (group === 'networking') return 'networking';
  if (group === 'delivery') return 'delivery';
  if (group === 'observability') return 'observability';
  return 'default';
}

function leafBase(service: CatalogService): string {
  return service.href.replace(/\/+$/, '') || '/portal';
}

function usesQueryTabs(service: CatalogService): boolean {
  return service.href === '/portal' || service.href === '/portal/console' || service.href === '/portal/service';
}

export function leavesForService(service: CatalogService): CatalogLeaf[] {
  const defs = DESK_LEAVES[service.id] || FAMILY_LEAVES[familyFor(service.group)] || FAMILY_LEAVES.default;
  const base = leafBase(service);
  return defs.map((leaf) => {
    if (leaf.id === 'overview') return { ...leaf, href: service.href };
    if (usesQueryTabs(service)) return { ...leaf, href: `${base}?tab=${encodeURIComponent(leaf.id)}` };
    return { ...leaf, href: `${base}/${leaf.id}` };
  });
}

export function leafIdsForService(service: CatalogService): string[] {
  return leavesForService(service).map((leaf) => leaf.id);
}

export const ZONE_LEAVES: CatalogLeaf[] = [
  { id: 'overview', label: 'Overview', href: '', action: 'list' },
  { id: 'dns', label: 'DNS', href: '', action: 'list' },
  { id: 'ssl', label: 'SSL/TLS', href: '', action: 'settings' },
  { id: 'security', label: 'Security', href: '', action: 'rule' },
  { id: 'waf', label: 'WAF', href: '', action: 'rule' },
  { id: 'speed', label: 'Speed', href: '', action: 'settings' },
  { id: 'caching', label: 'Caching', href: '', action: 'purge' },
  { id: 'rules', label: 'Rules', href: '', action: 'rule' },
  { id: 'network', label: 'Network', href: '', action: 'settings' },
  { id: 'traffic', label: 'Traffic', href: '', action: 'health_check' },
  { id: 'analytics', label: 'Analytics', href: '', action: 'metrics' },
].map((leaf) => ({
  ...leaf,
  href: leaf.id === 'overview' ? '/portal/domains' : `/portal/domains/zone/${leaf.id}`,
}));

export const MANAGE_ACCOUNT_LEAVES: CatalogLeaf[] = [
  { id: 'members', label: 'Members', href: '/portal/organization', action: 'list' },
  { id: 'billing', label: 'Billing', href: '/portal/billing', action: 'list' },
  { id: 'billable-usage', label: 'Billable usage', href: '/portal/usage', action: 'metrics' },
  { id: 'audit-log', label: 'Audit log', href: '/portal/account/audit-log', action: 'logs' },
  { id: 'configurations', label: 'Configurations', href: '/portal/account/configurations', action: 'settings' },
  { id: 'api-tokens', label: 'API tokens', href: '/portal/account/api-tokens', action: 'list' },
  { id: 'tagged-resources', label: 'Tagged resources', href: '/portal/account/tagged-resources', action: 'list' },
  { id: 'domain-registration', label: 'Domain registration', href: '/portal/domains', action: 'list' },
  { id: 'notifications', label: 'Notifications', href: '/portal/notifications', action: 'list' },
  { id: 'preferences', label: 'Preferences', href: '/portal/account/preferences', action: 'settings' },
];
