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
  workers: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'bindings', label: 'Bindings', action: 'bind' },
    { id: 'triggers', label: 'Triggers', action: 'trigger' },
    { id: 'routes', label: 'Routes', action: 'rule' },
    { id: 'domains', label: 'Custom domains', action: 'attach_hostname' },
    { id: 'variables', label: 'Variables', action: 'settings' },
    { id: 'deployments', label: 'Deployments', action: 'deploy' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  pages: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'deployments', label: 'Deployments', action: 'deploy' },
    { id: 'functions', label: 'Functions', action: 'deploy' },
    { id: 'environment', label: 'Environment', action: 'settings' },
    { id: 'domains', label: 'Custom domains', action: 'attach_hostname' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  kv: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'keys', label: 'Keys', action: 'put_state' },
    { id: 'objects', label: 'Objects', action: 'put_state' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'object-storage': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'buckets', label: 'Buckets', action: 'list' },
    { id: 'objects', label: 'Objects', action: 'put_state' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  secrets: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'objects', label: 'Values', action: 'settings' },
    { id: 'versions', label: 'Versions', action: 'list' },
    { id: 'metrics', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  d1: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'tables', label: 'Tables', action: 'list' },
    { id: 'query', label: 'Console', action: 'query' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  dns: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'zones', label: 'Zones', action: 'list' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'dnssec', label: 'DNSSEC', action: 'settings' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'managed-sql': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'metrics', label: 'Metrics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'email-routing': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'mailboxes', label: 'Mailboxes', action: 'list' },
    { id: 'forwards', label: 'Forwards', action: 'settings' },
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
  pipelines: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'pipelines', label: 'Pipelines', action: 'list' },
    { id: 'sources', label: 'Sources', action: 'settings' },
    { id: 'sinks', label: 'Sinks', action: 'settings' },
    { id: 'runs', label: 'Runs', action: 'run' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  artifacts: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'packages', label: 'Packages', action: 'list' },
    { id: 'versions', label: 'Versions', action: 'put_state' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  hyperdrive: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'origins', label: 'Origins', action: 'settings' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  images: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'library', label: 'Library', action: 'list' },
    { id: 'variants', label: 'Variants', action: 'put_state' },
    { id: 'transforms', label: 'Transforms', action: 'run' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  stream: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'videos', label: 'Videos', action: 'list' },
    { id: 'uploads', label: 'Uploads', action: 'put_state' },
    { id: 'playback', label: 'Playback', action: 'run' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'custom-hostnames': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'hostnames', label: 'Hostnames', action: 'attach_hostname' },
    { id: 'certificates', label: 'Certificates', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  snippets: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'snippets', label: 'Snippets', action: 'list' },
    { id: 'body', label: 'Body', action: 'settings' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  lists: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'lists', label: 'Lists', action: 'list' },
    { id: 'items', label: 'Items', action: 'put_state' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ip-lists': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'lists', label: 'Lists', action: 'list' },
    { id: 'entries', label: 'Entries', action: 'put_state' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'shared-rules': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'rulesets', label: 'Rulesets', action: 'list' },
    { id: 'rules', label: 'Rules', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  templates: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'templates', label: 'Templates', action: 'list' },
    { id: 'body', label: 'Body', action: 'settings' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  webhooks: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'endpoints', label: 'Endpoints', action: 'list' },
    { id: 'deliveries', label: 'Deliveries', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'log-export': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'destinations', label: 'Destinations', action: 'list' },
    { id: 'jobs', label: 'Jobs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'audit-log': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  preferences: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'display', label: 'Display', action: 'settings' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  dex: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'tests', label: 'Tests', action: 'run' },
    { id: 'results', label: 'Results', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  casb: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'scans', label: 'Scans', action: 'run' },
    { id: 'findings', label: 'Findings', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  dlp: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'profiles', label: 'Profiles', action: 'rule' },
    { id: 'matches', label: 'Matches', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'browser-isolation': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'rule' },
    { id: 'sessions', label: 'Sessions', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  waf: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'rules', label: 'Rules', action: 'rule' },
    { id: 'custom-rules', label: 'Custom rules', action: 'rule' },
    { id: 'managed', label: 'Managed rules', action: 'rule' },
    { id: 'tools', label: 'Tools', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  ddos: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  bots: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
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
  'page-shield': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'scripts', label: 'Scripts', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'api-shield': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'endpoints', label: 'Endpoints', action: 'rule' },
    { id: 'schema', label: 'Schema', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'rate-limiting': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'rules', label: 'Rules', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'security-center': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'findings', label: 'Findings', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  gateway: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'dns', label: 'DNS', action: 'rule' },
    { id: 'http', label: 'HTTP', action: 'rule' },
    { id: 'network', label: 'Network', action: 'rule' },
    { id: 'policies', label: 'Policies', action: 'rule' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  access: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'apps', label: 'Applications', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'rule' },
    { id: 'identity', label: 'Identity', action: 'settings' },
    { id: 'people', label: 'People', action: 'list' },
    { id: 'groups', label: 'Groups', action: 'list' },
    { id: 'devices', label: 'Devices', action: 'list' },
    { id: 'requests', label: 'Requests', action: 'logs' },
    { id: 'tokens', label: 'Service tokens', action: 'settings' },
    { id: 'traffic', label: 'Traffic rules', action: 'rule' },
    { id: 'sessions', label: 'Sessions', action: 'logs' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'zt-overview': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'apps', label: 'Applications', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'rule' },
    { id: 'identity', label: 'Identity', action: 'settings' },
    { id: 'people', label: 'People', action: 'list' },
    { id: 'groups', label: 'Groups', action: 'list' },
    { id: 'devices', label: 'Devices', action: 'list' },
    { id: 'requests', label: 'Requests', action: 'logs' },
    { id: 'tokens', label: 'Service tokens', action: 'settings' },
    { id: 'traffic', label: 'Traffic rules', action: 'rule' },
    { id: 'sessions', label: 'Sessions', action: 'logs' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  tunnels: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'hostnames', label: 'Public hostnames', action: 'rule' },
    { id: 'private', label: 'Private routes', action: 'rule' },
    { id: 'connectors', label: 'Connectors', action: 'health_check' },
    { id: 'access', label: 'Access', action: 'settings' },
    { id: 'install', label: 'Install', action: 'settings' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'load-balancing': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'pools', label: 'Pools', action: 'list' },
    { id: 'origins', label: 'Origins', action: 'rule' },
    { id: 'monitors', label: 'Monitors', action: 'health_check' },
    { id: 'routes', label: 'Routes', action: 'rule' },
    { id: 'health', label: 'Health', action: 'health_check' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  spectrum: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'applications', label: 'Applications', action: 'list' },
    { id: 'origins', label: 'Origins', action: 'rule' },
    { id: 'health', label: 'Health', action: 'health_check' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  wan: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'sites', label: 'Sites', action: 'list' },
    { id: 'routes', label: 'Routes', action: 'rule' },
    { id: 'health', label: 'Health', action: 'health_check' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'network-routes': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'routes', label: 'Routes', action: 'rule' },
    { id: 'origins', label: 'Origins', action: 'rule' },
    { id: 'health', label: 'Health', action: 'health_check' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  cache: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'list' },
    { id: 'rules', label: 'Rules', action: 'rule' },
    { id: 'purge', label: 'Purge', action: 'purge' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'cache-rules': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'rules', label: 'Rules', action: 'rule' },
    { id: 'match', label: 'Match', action: 'rule' },
    { id: 'purge', label: 'Purge', action: 'purge' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  speed: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'minify', label: 'Minify', action: 'rule' },
    { id: 'compression', label: 'Compression', action: 'rule' },
    { id: 'probe', label: 'Probe', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'waiting-room': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'rooms', label: 'Rooms', action: 'rule' },
    { id: 'queue', label: 'Queue', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  argo: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'routing', label: 'Routing', action: 'rule' },
    { id: 'analytics', label: 'Analytics', action: 'metrics' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'domain-list': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'domains', label: 'Domains', action: 'list' },
    { id: 'lock', label: 'Lock and privacy', action: 'settings' },
    { id: 'nameservers', label: 'Nameservers', action: 'settings' },
    { id: 'transfer', label: 'Transfer', action: 'settings' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  overview: FAMILY_LEAVES.default,
  logs: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'datasets', label: 'Datasets', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'tail', label: 'Live tail', action: 'logs' },
    { id: 'alerts', label: 'Alerts', action: 'rule' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  traces: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'traces', label: 'Traces', action: 'list' },
    { id: 'spans', label: 'Spans', action: 'query' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'alerts', label: 'Alerts', action: 'rule' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  dashboards: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'dashboards', label: 'Dashboards', action: 'list' },
    { id: 'widgets', label: 'Widgets', action: 'settings' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'abuse-reports': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'reports', label: 'Reports', action: 'list' },
    { id: 'review', label: 'Review', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'abuse-submit': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'submit', label: 'Submit', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'abuse-mitigations': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'mitigations', label: 'Mitigations', action: 'list' },
    { id: 'review', label: 'Review', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'abuse-notifications': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'targets', label: 'Targets', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'monetization-gateway': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'gateways', label: 'Gateways', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'monetization-policies': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'policies', label: 'Policies', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'monetization-settlements': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'settlements', label: 'Settlements', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'monetization-access': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'attempts', label: 'Attempts', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'threat-events': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'threat-indicators': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'indicators', label: 'Indicators', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'threat-reports': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'reports', label: 'Reports', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'threat-requirements': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'requirements', label: 'Requirements', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  recent: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'obs-overview': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'logs', label: 'Logs', action: 'logs' },
    { id: 'traces', label: 'Traces', action: 'query' },
    { id: 'dashboards', label: 'Dashboards', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'alerts', label: 'Alerts', action: 'rule' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  analytics: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'query', label: 'Query', action: 'query' },
    { id: 'funnel', label: 'Funnel', action: 'query' },
    { id: 'install', label: 'Install', action: 'settings' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  usage: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Records', action: 'list' },
    { id: 'rates', label: 'Rates', action: 'metrics' },
    { id: 'invoices', label: 'Invoices', action: 'list' },
  ],
  alerts: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'unread', label: 'Unread', action: 'list' },
    { id: 'alerts', label: 'Alert rules', action: 'rule' },
    { id: 'preferences', label: 'Preferences', action: 'settings' },
    { id: 'channels', label: 'Channels', action: 'settings' },
  ],
  'email-service': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'mailboxes', label: 'Mailboxes', action: 'list' },
    { id: 'sends', label: 'Sends', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  connectors: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'replicas', label: 'Replicas', action: 'list' },
    { id: 'check-in', label: 'Check-in', action: 'health_check' },
    { id: 'health', label: 'Health', action: 'health_check' },
    { id: 'install', label: 'Install', action: 'settings' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'api-tokens': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'tokens', label: 'Tokens', action: 'list' },
    { id: 'scopes', label: 'Scopes', action: 'settings' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'integration-apps': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'installs', label: 'Installs', action: 'list' },
    { id: 'catalog', label: 'Catalog', action: 'list' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'oss-stack': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'catalog', label: 'Catalog', action: 'list' },
    { id: 'probes', label: 'Probes', action: 'health_check' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  profile: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'details', label: 'Details', action: 'settings' },
    { id: 'keys', label: 'API keys', action: 'list' },
    { id: 'security', label: 'Security', action: 'settings' },
  ],
  members: [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'roster', label: 'Roster', action: 'list' },
    { id: 'invites', label: 'Invites', action: 'list' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'access-settings': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'identity', label: 'Identity', action: 'list' },
    { id: 'grants', label: 'Grants', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ent-zt': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Policies', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ent-rules': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Rules', action: 'rule' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ent-network': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Attachments', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ent-sla': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Clocks', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ent-audit': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Exports', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ent-support': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Tickets', action: 'list' },
    { id: 'events', label: 'Events', action: 'logs' },
    { id: 'settings', label: 'Settings', action: 'settings' },
  ],
  'ent-config': [
    { id: 'overview', label: 'Overview', action: 'list' },
    { id: 'records', label: 'Configurations', action: 'settings' },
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
