/**
 * Industry console journeys mapped onto ELSxGlobal desks.
 * Labels follow AWS / GCP / Alibaba step order. Runtime stays on this deployment.
 * This file does not claim those providers' fleets.
 */

export type WorkflowStepId =
  | 'list'
  | 'create'
  | 'configure'
  | 'deploy'
  | 'monitor'
  | 'manage'
  | 'history'
  | 'settings'
  | 'delete';

export type WorkflowStep = {
  id: WorkflowStepId;
  label: string;
  leafHints: string[];
};

export type DeskWorkflowMap = {
  deskId: string;
  category: string;
  sources: string[];
  sourceJourney: string[];
  ourFlow: string[];
  adapter: string;
};

export const WORKFLOW_STEPS: WorkflowStep[] = [
  { id: 'list', label: 'List', leafHints: ['overview', 'records'] },
  { id: 'create', label: 'Create', leafHints: ['overview'] },
  { id: 'configure', label: 'Configure', leafHints: ['bindings', 'objects', 'rules', 'policies', 'routes', 'query', 'records'] },
  { id: 'deploy', label: 'Deploy', leafHints: ['deployments', 'triggers', 'purge', 'health'] },
  { id: 'monitor', label: 'Monitor', leafHints: ['metrics', 'logs', 'events', 'analytics', 'alerts'] },
  { id: 'manage', label: 'Manage', leafHints: ['overview'] },
  { id: 'history', label: 'History', leafHints: ['logs', 'events'] },
  { id: 'settings', label: 'Settings', leafHints: ['settings'] },
  { id: 'delete', label: 'Delete', leafHints: ['overview'] },
];

const CATEGORY: Record<string, Omit<DeskWorkflowMap, 'deskId'>> = {
  compute: {
    category: 'compute',
    sources: ['AWS Lambda / ECS', 'Google Cloud Run / Cloud Functions', 'Alibaba Function Compute'],
    sourceJourney: [
      'Create the function or service with a name and runtime',
      'Configure code, bindings, triggers, and scaling',
      'Deploy or publish a revision',
      'Invoke or open the endpoint and read the live result',
      'Monitor metrics and logs',
      'Manage revisions, pause, or edit settings',
      'Delete the resource',
    ],
    ourFlow: [
      'List recorded workloads on this deployment',
      'Create a named resource',
      'Configure bindings, triggers, or image settings',
      'Deploy or run against the in-process runtime when it exists',
      'Read stored metrics and logs, or Unavailable',
      'Edit, enable, or disable',
      'Review revision and catalog events',
      'Delete the record',
    ],
    adapter: 'In-process invoke at /w or /p when the desk publishes it. Missing orchestrator stays Unavailable.',
  },
  ai: {
    category: 'ai',
    sources: ['Amazon Bedrock playground', 'Vertex AI / Gemini Studio', 'Alibaba Model Studio'],
    sourceJourney: [
      'Select or create a model, index, or agent',
      'Configure keys, tools, and retrieval',
      'Run a playground prompt',
      'Read the completion result',
      'Monitor request logs and spend',
      'Manage versions and settings',
      'Delete the resource',
    ],
    ourFlow: [
      'List AI records',
      'Create a gateway, model request, index, or agent',
      'Configure keys and tools after the gateway probe succeeds',
      'Run inference only when the probe is healthy',
      'Read stored request rows; spend stays Unavailable unless metered',
      'Edit or disable',
      'Review events',
      'Delete',
    ],
    adapter: 'Completions wait for the AI gateway probe. Unreachable stays Unavailable.',
  },
  storage: {
    category: 'storage',
    sources: ['Amazon S3', 'Google Cloud Storage', 'Alibaba OSS'],
    sourceJourney: [
      'Create a bucket or namespace',
      'Configure access, versioning, and lifecycle',
      'Upload or put an object or key',
      'Read or download',
      'Monitor request and storage metrics',
      'Manage versions',
      'Delete objects, then the bucket',
    ],
    ourFlow: [
      'List buckets, namespaces, secrets, pipelines, or artifacts',
      'Create the named store',
      'Configure public read, TTL, or pipeline source and sink',
      'Put objects or keys; public objects answer at /s/<bucket>/<key>',
      'Show stored counts; request metrics Unavailable unless written',
      'Secrets stay write-only; revisions increment on save',
      'Review events',
      'Delete',
    ],
    adapter: 'This deployment store. No S3-compatible marketing.',
  },
  database: {
    category: 'database',
    sources: ['Amazon RDS', 'Google Cloud SQL', 'Alibaba ApsaraDB RDS'],
    sourceJourney: [
      'Create an instance with engine and credentials',
      'Configure network and users',
      'Wait until the host is available',
      'Connect and run a query',
      'Monitor CPU, connections, and storage',
      'Modify settings',
      'Delete, optionally with a snapshot',
    ],
    ourFlow: [
      'List database requests',
      'Create a named engine request',
      'Record host and credentials when issued',
      'Run SELECT only after a host is recorded',
      'CPU, replicas, and backups stay Unavailable unless published',
      'Edit recorded settings',
      'Review events',
      'Delete the request row',
    ],
    adapter: 'Hosts appear only after they are recorded. Query runner fails closed without credentials.',
  },
  networking: {
    category: 'networking',
    sources: ['AWS ELB / PrivateLink', 'Google Cloud Load Balancing', 'Alibaba SLB'],
    sourceJourney: [
      'Create a load balancer, listener, or route',
      'Register targets or origins',
      'Configure health checks',
      'Attach the listener',
      'Monitor healthy host count',
      'Modify routing',
      'Delete',
    ],
    ourFlow: [
      'List pools, tunnels, connectors, Spectrum, WAN, or path routes',
      'Create the named record',
      'Save origin, port, and path',
      'Run a health check that records the probe time',
      'Health is healthy only after a real probe result is stored',
      'Edit routes',
      'Review events',
      'Delete',
    ],
    adapter: 'Tunnels are FRP / vh-connect. Public URLs only if the tunnel runtime publishes them.',
  },
  security: {
    category: 'security',
    sources: ['AWS WAF', 'Google Cloud Armor', 'Alibaba Cloud WAF'],
    sourceJourney: [
      'Create a protection policy or web ACL',
      'Add rules and default action',
      'Associate the policy with a hostname or resource',
      'Enable detect or block',
      'Monitor allowed, counted, and blocked requests',
      'Edit rule order and settings',
      'Delete the policy',
    ],
    ourFlow: [
      'List policies for this account',
      'Create a named policy and hostname',
      'Save match and action rules',
      'Attach the hostname; inspect /c/ and /w/ on this deployment',
      'Hit counts stay Unavailable unless a writer stores them',
      'Switch detect or block, enable or disable',
      'Review events',
      'Delete',
    ],
    adapter: 'edge-waf is STATUS later. In-process inspect stays usable.',
  },
  delivery: {
    category: 'delivery',
    sources: ['Amazon CloudFront', 'Google Cloud CDN', 'Alibaba Cloud CDN'],
    sourceJourney: [
      'Create a distribution or CDN domain',
      'Set origin and cache behavior',
      'Deploy or wait for the CNAME',
      'Purge cached paths',
      'Monitor hit rate, bandwidth, and PoPs',
      'Edit TTL and rules',
      'Delete',
    ],
    ourFlow: [
      'List cache policies',
      'Create a policy and origin',
      'Save TTL and path rules',
      'Purge records a purge time on this deployment; /c/<policy>/ caches a public origin here',
      'Cache hit rate, PoP map, and bandwidth stay Unavailable',
      'Edit settings',
      'Review events',
      'Delete',
    ],
    adapter: 'edge-cdn is STATUS later. No global PoP map.',
  },
  zeroTrust: {
    category: 'zeroTrust',
    sources: ['AWS Verified Access', 'Google Identity-Aware Proxy', 'Alibaba IDaaS'],
    sourceJourney: [
      'Create an access instance or enable IAP',
      'Add the application endpoint',
      'Attach identity and device policy',
      'Publish DNS or the app URL',
      'Monitor access logs',
      'Edit principals and policy',
      'Delete the endpoint',
    ],
    ourFlow: [
      'List access, gateway, DEX, CASB, DLP, or isolation records',
      'Create the named policy',
      'Save match, hostname, and action',
      'Enable the policy on this account',
      'Hits and sessions appear only when stored',
      'Edit or disable',
      'Review events',
      'Delete',
    ],
    adapter: 'Account Access desk. Isolate fleets are not attached. No Tor operation.',
  },
  domains: {
    category: 'domains',
    sources: ['Amazon Route 53', 'Google Cloud DNS / Cloud Domains', 'Alibaba Cloud DNS'],
    sourceJourney: [
      'Register or add the domain',
      'Create the hosted zone and copy nameservers',
      'Create records',
      'Wait for delegation',
      'Monitor health checks',
      'Manage lock, privacy, and transfer',
      'Delete records or transfer out',
    ],
    ourFlow: [
      'List domains, zones, mailboxes, or custom hostnames',
      'Register or add through the live registrar path',
      'Save nameservers and DNS records',
      'Delegate nameservers at the registrar',
      'Show recorded status; public resolution follows delegation',
      'Lock, privacy, DNS, and transfer code only when that provider API supports the action',
      'Review domain operations',
      'Delete a record when the API allows it',
    ],
    adapter: 'VaultHost is a NameSilo reseller, not ICANN. Namecheap and ResellerClub actions follow registrarCapabilities.',
  },
  email: {
    category: 'email',
    sources: ['Amazon SES', 'Google Workspace Gmail routing', 'Alibaba DirectMail'],
    sourceJourney: [
      'Create and verify a sending identity',
      'Publish DNS authentication records',
      'Create a sender or mailbox',
      'Send a test message',
      'Monitor delivery and bounces',
      'Edit routing rules',
      'Delete the identity',
    ],
    ourFlow: [
      'List mailboxes, forwards, or send records',
      'Create the mailbox or sender record',
      'Save forwarding and from-address settings',
      'Send through the existing mail path when configured',
      'Read mail_outbox and email_log; empty stays empty',
      'Edit routing',
      'Review send history',
      'Delete the mailbox record',
    ],
    adapter: 'SMTP must be set on auth and app. Missing mail stays an honest error.',
  },
  observability: {
    category: 'observability',
    sources: ['Amazon CloudWatch', 'Google Cloud Logging / Monitoring', 'Alibaba SLS / CloudMonitor'],
    sourceJourney: [
      'Open the log group or dashboard',
      'Write or ingest events',
      'Query and filter',
      'Create an alarm or dashboard',
      'Read metrics',
      'Edit retention and notifications',
      'Delete the alarm or dataset',
    ],
    ourFlow: [
      'List datasets, traces, dashboards, alerts, or usage rows',
      'Create a named dataset or rule',
      'Save query text and alert targets',
      'Reload stored events',
      'Live tail stays Unavailable unless an API returns lines',
      'Edit retention notes',
      'Review catalog events',
      'Delete the dataset record',
    ],
    adapter: 'First-party analytics and meter rows. Empty stays empty.',
  },
  billing: {
    category: 'billing',
    sources: ['AWS Billing and Cost Management', 'Google Cloud Billing', 'Alibaba User Center billing'],
    sourceJourney: [
      'Open bills and invoices',
      'Review usage by service',
      'Set budgets or alerts',
      'Pay outstanding invoices',
      'Download invoices',
      'Update payment preference',
      'Close or credit a charge',
    ],
    ourFlow: [
      'List invoices, quotes, credit notes, retainers, and licenses',
      'Read usage meter rows',
      'Open an invoice detail',
      'Pay through Razorpay or wallet when the invoice is payable',
      'GST rows come from hosting_invoices and tax_records',
      'Empty billing stays empty',
      'Review payment status',
      'No fake card vault',
    ],
    adapter: 'Razorpay is the live payment path.',
  },
  account: {
    category: 'account',
    sources: ['AWS account settings', 'Google Cloud IAM', 'Alibaba RAM'],
    sourceJourney: [
      'Open the account home',
      'Create users, keys, or preferences',
      'Assign roles',
      'Use the resource',
      'Read the audit log',
      'Rotate keys',
      'Remove access',
    ],
    ourFlow: [
      'Open overview, services, profile, members, or tokens',
      'Create or invite through the existing account APIs',
      'Save preferences and scopes',
      'Use entitled desks',
      'Read stored audit rows',
      'Rotate tokens; secrets shown once',
      'Revoke',
    ],
    adapter: 'Admin role stays on app_metadata. JWT checks use getUser().',
  },
};

const DESK_CATEGORY: Record<string, string> = {
  overview: 'account',
  console: 'account',
  services: 'account',
  'domain-list': 'domains',
  dns: 'domains',
  'email-routing': 'email',
  'custom-hostnames': 'domains',
  recent: 'observability',
  'obs-overview': 'observability',
  logs: 'observability',
  traces: 'observability',
  analytics: 'observability',
  alerts: 'observability',
  dashboards: 'observability',
  usage: 'billing',
  workers: 'compute',
  pages: 'compute',
  'durable-objects': 'compute',
  queues: 'compute',
  workflows: 'compute',
  containers: 'compute',
  'browser-run': 'compute',
  'email-service': 'email',
  sandboxes: 'compute',
  'ai-gateway': 'ai',
  'workers-ai': 'ai',
  'ai-search': 'ai',
  vectorize: 'ai',
  agents: 'ai',
  'object-storage': 'storage',
  kv: 'storage',
  secrets: 'storage',
  pipelines: 'storage',
  artifacts: 'storage',
  'managed-sql': 'database',
  d1: 'database',
  hyperdrive: 'database',
  images: 'storage',
  stream: 'storage',
  'zt-overview': 'zeroTrust',
  access: 'zeroTrust',
  gateway: 'zeroTrust',
  tunnels: 'networking',
  dex: 'zeroTrust',
  casb: 'zeroTrust',
  dlp: 'zeroTrust',
  'browser-isolation': 'zeroTrust',
  connectors: 'networking',
  'load-balancing': 'networking',
  spectrum: 'networking',
  wan: 'networking',
  'network-routes': 'networking',
  waf: 'security',
  ddos: 'security',
  bots: 'security',
  turnstile: 'security',
  ssl: 'security',
  'page-shield': 'security',
  'api-shield': 'security',
  'rate-limiting': 'security',
  'security-center': 'security',
  'abuse-reports': 'security',
  'abuse-submit': 'security',
  'abuse-mitigations': 'security',
  'abuse-notifications': 'security',
  'monetization-gateway': 'billing',
  'monetization-policies': 'billing',
  'monetization-settlements': 'billing',
  'monetization-access': 'billing',
  'threat-events': 'security',
  'threat-indicators': 'security',
  'threat-reports': 'security',
  'threat-requirements': 'security',
  cache: 'delivery',
  speed: 'delivery',
  'cache-rules': 'delivery',
  'waiting-room': 'delivery',
  argo: 'delivery',
  snippets: 'compute',
  lists: 'security',
  'ip-lists': 'security',
  'shared-rules': 'security',
  templates: 'compute',
  'integration-apps': 'account',
  'oss-stack': 'account',
  webhooks: 'observability',
  'log-export': 'observability',
  profile: 'account',
  members: 'account',
  'api-tokens': 'account',
  'audit-log': 'account',
  preferences: 'account',
  'access-settings': 'account',
  'ent-zt': 'zeroTrust',
  'ent-rules': 'security',
  'ent-network': 'networking',
  'ent-sla': 'account',
  'ent-audit': 'account',
  'ent-support': 'account',
  'ent-config': 'account',
};

export function workflowForDesk(deskId: string): DeskWorkflowMap {
  const category = DESK_CATEGORY[deskId] || 'account';
  const base = CATEGORY[category] || CATEGORY.account;
  return { deskId, ...base };
}

export function workflowStepForLeaf(leaf: string | undefined): WorkflowStepId {
  const id = leaf || 'overview';
  if (id === 'overview') return 'list';
  if (id === 'settings') return 'settings';
  if (['logs', 'events', 'metrics', 'analytics', 'alerts', 'query'].includes(id)) return 'monitor';
  if (['deployments', 'triggers', 'purge', 'health', 'sessions', 'instances'].includes(id)) return 'deploy';
  if (id === 'history') return 'history';
  return 'configure';
}

export function allDeskWorkflows(): DeskWorkflowMap[] {
  return Object.keys(DESK_CATEGORY).map((deskId) => workflowForDesk(deskId));
}
