import type { PlanDefinition } from '@/lib/platform/plan-registry';

const FEATURE_COPY: Record<string, string> = {
  'Certificate requested after hostname': 'SSL certificate after your domain is connected',
  'Mailboxes are a separate email SKU': 'Email hosting available separately',
  'Portal desk after credentials': 'Manage from the customer portal',
  'Daily backups are a separate SKU': 'Daily backups available as an add-on',
  'backup-daily is a separate SKU': 'Daily backups available as an add-on',
  'Daily backup SKU': 'Daily backups',
  'Runtime reported on the desk': 'Live runtime status in the portal',
  '99.9% SLA target (claims registry)': '99.9% SLA target',
  'Adapter status on the desk': 'Service status in the portal',
  'Orchestrator status on the desk': 'Orchestrator status in the portal',
  'Builder status on the desk': 'Builder status in the portal',
  'Broker status on the desk': 'Broker status in the portal',
  'Connection fields after assignment': 'Connection details after setup',
  'Host, port, and database name after assignment': 'Host, port, and database name after setup',
  'Password is not returned by the desk': 'Password delivered securely at setup',
  'SELECT after host and credentials are recorded': 'Query console after setup',
  'Completions after a successful probe': 'Completions once the service is online',
  'Ticket review during staff hours': 'Ticket review during business hours',
  'Priority staff queue': 'Priority support queue',
  'Staging label on the catalog row': 'Staging environment on request',
  'Update work is staff-scoped': 'Updates handled by our team',
  'Revenue share via staff payouts': 'Revenue share payouts',
  'Requires Tor daemon on node': 'Requires Tor support on the server',
  'Portal address after fulfillment records it': 'IP address shown in the portal after setup',
  'Portal certificate desk': 'Certificate management in the portal',
  'Staff response retainer hours': 'Incident response hours',
  'Website catalog label': 'Website hosting',
  'Bandwidth catalog label': 'Bandwidth assigned with this SKU',
  'Malware scan is not a published cleaner': 'Security help through support',
  'Uplink class confirmed at fulfillment': 'Network uplink confirmed during setup',
  'Worker inventory': 'Worker management',
  'Larger worker inventory': 'More workers',
  'Stored source and route': 'Script source and routing',
  'Paid plan required': 'Included with your plan',
  'Inventory suspend and resume': 'Suspend and resume workers',
  'Account-scoped buckets': 'Private buckets',
  'Region names are inventory labels': 'Region names recorded on the account',
  'Inventory region labels': 'Region names recorded on the account',
  'S3 keys only when adapter is live': 'Object-store keys when the adapter is live',
  'PostgreSQL 17 or MySQL 8 request': 'PostgreSQL 17 or MySQL 8',
  'Pending until a host is recorded': 'Setup status in the portal',
  'Namespace inventory': 'Namespace management',
  'Workload inventory': 'Workload management',
  'Workload names and image refs': 'Container image configuration',
  'Usage records when metered': 'Usage tracking',
  'Gateway probe status': 'Gateway status',
  'Playground when operational': 'Playground when the service is online',
  'Playground when runtime answers': 'Playground when the service is online',
  'Streaming completions when runtime answers': 'Streaming responses when the service is online',
  'Hours recorded on tickets': 'Hours tracked on tickets',
  'Record publish when PowerDNS is healthy': 'DNS record publishing',
  'White-label nameserver notes': 'White-label nameserver guidance',
  'Pages project inventory': 'Project management',
  'Stored git remote': 'Git repository connection',
  'Optional stored hostname': 'Custom hostname',
  'Queue inventory': 'Queue management',
  'Stored max length': 'Configurable queue length',
  'Optional failed-queue name': 'Optional dead-letter queue',
  'Adapter push when connector=real': 'Edge publishing when connected',
  'OWASP Core ruleset metadata': 'OWASP Core ruleset options',
  'Domain-validated certificate request': 'Domain-validated certificate',
  'WHOIS privacy when registrar supports': 'WHOIS privacy where supported',
  'Checkout term 1–10 years': 'Register for 1 to 10 years',
  'DNS at VaultDNS optional': 'VaultDNS is optional',
};

/** Customer-facing wording for a catalog feature. */
export function planFeatureLabel(feature: string): string {
  const mapped = FEATURE_COPY[feature];
  if (mapped) return mapped;
  return feature
    .replace(/^Catalog:\s*/, '')
    .replace(/\s+catalog label$/i, '')
    .replace(/\s+labels?$/i, '');
}

const CATEGORY_COPY: Record<string, string> = {
  shared_hosting: 'Website hosting with setup handled by our team.',
  vps: 'Virtual private servers for apps, APIs, and databases.',
  wordpress: 'Managed WordPress hosting with help from our team.',
  dedicated: 'Dedicated bare-metal servers for demanding workloads.',
  email_hosting: 'Business email on your own domain.',
  object_storage: 'Storage for files, backups, and application assets.',
  managed_db: 'Managed PostgreSQL or MySQL databases for your applications.',
  dns: 'DNS hosting for your domains.',
  edge_compute: 'Run lightweight worker code for your applications.',
  containers: 'Container namespaces for your applications.',
  tunnels: 'Tunnels for remote access and staging.',
  ai_services: 'AI gateway and inference access for your applications.',
  pages: 'Hosting for static sites and frontend projects.',
  kv_store: 'Key-value storage for application configuration.',
  queues: 'Message queues for application workloads.',
  analytics: 'Privacy-friendly analytics for your websites.',
  website_builder: 'A managed website builder for small businesses.',
  cdn: 'Content delivery controls for your websites (beta).',
  waf: 'Web application firewall controls for your sites (beta).',
  backup: 'Backup add-ons fulfilled by staff after purchase.',
  reseller: 'Reseller hosting with a staff-issued white-label brand kit.',
  domains: 'Register and manage your domain in one place.',
  ssl: 'An SSL certificate for your website.',
  static_ip: 'A static IPv4 address for your service.',
  ddos: 'DDoS incident support for your services.',
};

/** Customer-facing summary of a plan. */
export function planSummary(plan: Pick<PlanDefinition, 'category' | 'name' | 'short_description'>): string {
  const copy = CATEGORY_COPY[plan.category];
  if (copy) return copy;
  const internal = /SKU|catalog|desk|inventory|claims registry|adapter|not claimed|fulfillment|deployment|seat cap/i;
  return internal.test(plan.short_description) ? `${plan.name} from VaultHost, billed in INR with local support.` : plan.short_description;
}

export function planFeatureLabels(features: string[]): string[] {
  return Array.from(new Set(features.filter((feature) => feature !== 'Paid plan required').map(planFeatureLabel)));
}
