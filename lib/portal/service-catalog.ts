/**
 * Portal service catalog — account sidebar information architecture.
 * Labels are VaultHost product names. Runtime honesty stays on each desk.
 */

export type CatalogGroupId =
  | 'overview'
  | 'domains'
  | 'recent'
  | 'observability'
  | 'compute'
  | 'ai'
  | 'storage'
  | 'database'
  | 'images'
  | 'zeroTrust'
  | 'networking'
  | 'security'
  | 'abuse'
  | 'monetization'
  | 'threat'
  | 'delivery'
  | 'reusability'
  | 'integrations'
  | 'settings'
  | 'billing'
  | 'work'
  | 'account'
  | 'enterprise';

export type CatalogField = { key: string; label: string; placeholder?: string };

export type CatalogService = {
  id: string;
  label: string;
  href: string;
  group: CatalogGroupId;
  summary: string;
  existingDesk?: boolean;
  inventoryKind?: string;
  enterpriseOnly?: boolean;
  fields: CatalogField[];
  operator: string[];
};

export const CATALOG_GROUPS: ReadonlyArray<{ id: CatalogGroupId; label: string; href: string }> = [
  { id: 'overview', label: 'Overview', href: '/portal' },
  { id: 'domains', label: 'Domains', href: '/portal/hub/domains' },
  { id: 'recent', label: 'Recent', href: '/portal/recent' },
  { id: 'observability', label: 'Observability', href: '/portal/hub/observability' },
  { id: 'compute', label: 'Compute', href: '/portal/hub/compute' },
  { id: 'ai', label: 'AI', href: '/portal/hub/ai' },
  { id: 'storage', label: 'Storage', href: '/portal/hub/storage' },
  { id: 'database', label: 'Database', href: '/portal/hub/database' },
  { id: 'images', label: 'Images', href: '/portal/hub/images' },
  { id: 'zeroTrust', label: 'Zero Trust', href: '/portal/hub/zeroTrust' },
  { id: 'networking', label: 'Networking', href: '/portal/hub/networking' },
  { id: 'security', label: 'Application Security', href: '/portal/hub/security' },
  { id: 'abuse', label: 'Abuse enforcement', href: '/portal/hub/abuse' },
  { id: 'monetization', label: 'Monetization', href: '/portal/hub/monetization' },
  { id: 'threat', label: 'Threat defense', href: '/portal/hub/threat' },
  { id: 'delivery', label: 'Delivery & performance', href: '/portal/hub/delivery' },
  { id: 'reusability', label: 'Reusability', href: '/portal/hub/reusability' },
  { id: 'integrations', label: 'Integrations', href: '/portal/hub/integrations' },
  { id: 'settings', label: 'Settings', href: '/portal/hub/settings' },
  { id: 'billing', label: 'Billing', href: '/portal/billing' },
  { id: 'work', label: 'Partners & deals', href: '/portal/partners' },
  { id: 'account', label: 'Account', href: '/portal/profile' },
  { id: 'enterprise', label: 'Enterprise', href: '/portal/hub/enterprise' },
];

const NAME: CatalogField = { key: 'name', label: 'Name', placeholder: 'office-api' };
const ENV: CatalogField = { key: 'environment', label: 'Environment', placeholder: 'production' };
const HOST: CatalogField = { key: 'hostname', label: 'Hostname', placeholder: 'app.example.com' };
const STATUS: CatalogField = { key: 'status', label: 'Status', placeholder: 'recorded' };

function desk(
  id: string,
  label: string,
  group: CatalogGroupId,
  summary: string,
  fields: CatalogField[],
  operator: string[],
  existingHref?: string,
): CatalogService {
  return {
    id,
    label,
    href: existingHref || `/portal/desk/${id}`,
    group,
    summary,
    existingDesk: Boolean(existingHref),
    inventoryKind: existingHref ? undefined : id,
    enterpriseOnly: group === 'enterprise',
    fields,
    operator,
  };
}

export const CATALOG_SERVICES: readonly CatalogService[] = [
  desk('overview', 'Account overview', 'overview', 'Account home, paid services, and desk status.', [NAME], ['Plan', 'Setup', 'Open tickets'], '/portal'),
  desk('console', 'Operations console', 'overview', 'Signed-in operations console for this account.', [NAME], ['Desks', 'Usage'], '/portal/console'),
  desk('services', 'My services', 'overview', 'Purchased hosting and cloud services.', [NAME], ['Status', 'Plan'], '/portal/service'),

  desk('domain-list', 'Domain list', 'domains', 'Registered and transferred domains on this account. Backend: /api/portal/domains and NameSilo registrar controls.', [HOST], ['Registrar', 'Expiry', 'Nameservers'], '/portal/domains'),
  desk('dns', 'DNS records', 'domains', 'Zone and record inventory on /api/cloud/dns. Public resolution follows nameserver delegation.', [HOST], ['Zone status', 'DNSSEC', 'Records'], '/portal/cloud/dns'),
  desk('email-routing', 'Email routing', 'domains', 'Mailbox and routing records for domains on this account.', [HOST], ['Mailboxes', 'Forwarding'], '/portal/email'),
  desk('custom-hostnames', 'Custom hostnames', 'domains', 'Customer hostnames attached to Pages, CDN, or tunnels.', [HOST, ENV], ['Certificate', 'Origin', 'Status']),

  desk('recent', 'Recent activity', 'recent', 'Latest desk writes, deploys, and account events.', [NAME], ['When', 'Desk', 'Outcome'], '/portal/recent'),

  desk('obs-overview', 'Observability overview', 'observability', 'Logs, traces, analytics, and alerts for this account.', [NAME], ['Datasets', 'Retention'], '/portal/hub/observability'),
  desk('logs', 'Logs', 'observability', 'Stored request and worker log rows. Empty stays empty.', [NAME, ENV], ['Dataset', 'Rows', 'Last event']),
  desk('traces', 'Traces', 'observability', 'Recorded request traces when a desk writes them.', [NAME], ['Trace id', 'Duration', 'Status']),
  desk('analytics', 'Analytics', 'observability', 'Site analytics for entitled accounts.', [HOST], ['Pageviews', 'Visitors'], '/portal/analytics'),
  desk('alerts', 'Alerts', 'observability', 'Notification rules and delivery targets.', [NAME], ['Channel', 'Last fire'], '/portal/notifications'),
  desk('dashboards', 'Dashboards', 'observability', 'Saved observability views for this account.', [NAME], ['Widgets', 'Updated']),
  desk('usage', 'Usage and cost', 'observability', 'Metered usage explorer.', [NAME], ['Period', 'Quantity'], '/portal/usage'),

  desk('workers', 'Workers', 'compute', 'Stored scripts invoke at /w/<name>/ on this deployment.', [NAME, ENV], ['Runtime', 'Status', 'Last invoke'], '/portal/cloud/workers'),
  desk('pages', 'Pages', 'compute', 'Git-backed projects. Deployment state answers at /p/<name>/.', [NAME, HOST], ['Branch', 'Last deploy'], '/portal/cloud/pages'),
  desk('durable-objects', 'Durable Objects', 'compute', 'Named stateful objects recorded for this account.', [NAME, ENV], ['Class', 'Storage', 'Status']),
  desk('queues', 'Queues', 'compute', 'Publish, consume, ack, and purge on this deployment.', [NAME], ['Available', 'In flight'], '/portal/cloud/queues'),
  desk('workflows', 'Workflows', 'compute', 'Multi-step workflow definitions and instance records.', [NAME, ENV], ['Last run', 'State']),
  desk('containers', 'Containers', 'compute', 'Namespace and workload inventory.', [NAME], ['Image', 'Replicas'], '/portal/cloud/containers'),
  desk('browser-run', 'Browser Run', 'compute', 'Headless browser session records.', [NAME, ENV], ['Session', 'Status']),
  desk('email-service', 'Email Service', 'compute', 'Transactional send records for this account.', [NAME], ['From', 'Last send'], '/portal/email-service'),
  desk('sandboxes', 'Sandboxes', 'compute', 'Isolated execution records.', [NAME, ENV], ['Runtime', 'Status']),

  desk('ai-gateway', 'AI Gateway', 'ai', 'Account keys and completions after the gateway probe succeeds.', [NAME], ['Runtime', 'Spend'], '/portal/cloud/ai'),
  desk('workers-ai', 'Workers AI', 'ai', 'Model catalog and inference request records.', [NAME], ['Model', 'Last call']),
  desk('ai-search', 'AI Search', 'ai', 'Retrieval indexes recorded for this account.', [NAME], ['Documents', 'Status']),
  desk('vectorize', 'Vectorize', 'ai', 'Vector index inventory.', [NAME], ['Dimensions', 'Vectors']),
  desk('agents', 'Agents', 'ai', 'Agent definitions and session records.', [NAME, ENV], ['Tools', 'Last session']),

  desk('object-storage', 'Object storage', 'storage', 'Buckets and objects. Public objects answer at /s/<bucket>/<key>.', [NAME], ['Objects', 'Public read'], '/portal/cloud/storage'),
  desk('kv', 'KV', 'storage', 'Namespace and key inventory.', [NAME], ['Keys', 'TTL'], '/portal/cloud/kv'),
  desk('secrets', 'Secrets Store', 'storage', 'Named secrets. Values are write-only after save.', [NAME, ENV], ['Version', 'Updated']),
  desk('pipelines', 'Pipelines', 'storage', 'Ingest pipeline records.', [NAME], ['Source', 'Sink', 'Status']),
  desk('artifacts', 'Artifacts', 'storage', 'Versioned artifact records.', [NAME], ['Revision', 'Size']),

  desk('managed-sql', 'Managed SQL', 'database', 'PostgreSQL or MySQL request rows and recorded hosts.', [NAME], ['Engine', 'Host', 'Query runner'], '/portal/cloud/database'),
  desk('d1', 'Serverless SQL', 'database', 'Account SQL databases recorded for this deployment.', [NAME, ENV], ['Engine', 'Status']),
  desk('hyperdrive', 'Hyperdrive', 'database', 'Database acceleration configs pointing at a recorded origin.', [NAME, HOST], ['Origin', 'Status']),

  desk('images', 'Images', 'images', 'Uploaded images and in-process transform variants on this deployment.', [NAME], ['Variants', 'Status']),
  desk('stream', 'Stream', 'images', 'Video asset records.', [NAME], ['Duration', 'Status']),

  desk('zt-overview', 'Zero Trust overview', 'zeroTrust', 'Access, gateway, and tunnel posture for this account.', [NAME], ['Apps', 'Policies'], '/portal/zero-trust'),
  desk('access', 'Access', 'zeroTrust', 'Application access policies.', [NAME, HOST], ['Policy', 'Sessions'], '/portal/app-access'),
  desk('gateway', 'Gateway', 'zeroTrust', 'DNS, HTTP, and network inspection policies.', [NAME], ['Policy', 'Hits']),
  desk('tunnels', 'Tunnels', 'zeroTrust', 'Named tunnels and connector check-in.', [NAME], ['OS', 'Status', 'Replicas'], '/portal/cloud/tunnels'),
  desk('dex', 'Digital experience', 'zeroTrust', 'Device and path test records.', [NAME], ['Target', 'Last test']),
  desk('casb', 'CASB', 'zeroTrust', 'SaaS scan findings recorded for this account.', [NAME], ['App', 'Findings']),
  desk('dlp', 'Data loss prevention', 'zeroTrust', 'DLP profile records.', [NAME], ['Profiles', 'Matches']),
  desk('browser-isolation', 'Browser isolation', 'zeroTrust', 'Isolation policy records.', [NAME], ['Policy', 'Status']),

  desk('connectors', 'Connectors', 'networking', 'Tunnel connectors and appliance records.', [NAME], ['OS', 'Last seen'], '/portal/connectors'),
  desk('load-balancing', 'Load balancing', 'networking', 'Origin pool and health-check records.', [NAME, HOST], ['Pools', 'Health']),
  desk('spectrum', 'Spectrum', 'networking', 'TCP or UDP application records.', [NAME], ['Port', 'Origin']),
  desk('wan', 'WAN', 'networking', 'Site and route records for private connectivity.', [NAME], ['Sites', 'Routes']),
  desk('network-routes', 'Routes', 'networking', 'Published path routes for tunnels and origins.', [NAME], ['Path', 'Origin']),

  desk('waf', 'WAF', 'security', 'Detect or block policies inspect /c/ and /w/ on this deployment.', [NAME, HOST], ['Mode', 'Ruleset'], '/portal/cloud/waf'),
  desk('ddos', 'DDoS', 'security', 'Availability policy records. This is not a scrubbing fleet claim.', [NAME, HOST], ['Mode', 'Status']),
  desk('bots', 'Bot management', 'security', 'Bot policy records.', [NAME, HOST], ['Mode', 'Status']),
  desk('turnstile', 'Turnstile', 'security', 'Challenge widget records.', [NAME, HOST], ['Site key', 'Status']),
  desk('ssl', 'SSL/TLS', 'security', 'Certificate records for hostnames on this account.', [HOST], ['Issuer', 'Expiry']),
  desk('page-shield', 'Page Shield', 'security', 'Client-side script inventory.', [HOST], ['Scripts', 'Last scan']),
  desk('api-shield', 'API Shield', 'security', 'API schema and endpoint records.', [NAME, HOST], ['Endpoints', 'Status']),
  desk('rate-limiting', 'Rate limiting', 'security', 'Rate-limit rule records.', [NAME], ['Threshold', 'Action']),
  desk('security-center', 'Security Center', 'security', 'Account security findings.', [NAME], ['Severity', 'Status']),

  desk('abuse-reports', 'Abuse reports', 'abuse', 'Reports filed against or by this account.', [NAME, HOST], ['Type', 'Status']),
  desk('abuse-submit', 'Submit abuse report', 'abuse', 'File a new abuse report for staff review.', [HOST, STATUS], ['Submitted', 'Review']),
  desk('abuse-mitigations', 'Mitigations', 'abuse', 'Mitigation records and review requests.', [NAME], ['Action', 'Review']),
  desk('abuse-notifications', 'Abuse notifications', 'abuse', 'Alert targets for new abuse reports.', [NAME], ['Channel', 'Enabled']),

  desk('monetization-gateway', 'Monetization Gateway', 'monetization', 'Paid-access gateway records for APIs and sites.', [NAME, HOST], ['Price', 'Status']),
  desk('monetization-policies', 'Payment policies', 'monetization', 'Which requests require payment.', [NAME], ['Match', 'Amount']),
  desk('monetization-settlements', 'Settlements', 'monetization', 'Recorded settlement rows.', [NAME], ['Amount', 'Status']),
  desk('monetization-access', 'Paid access log', 'monetization', 'Access attempts against paid resources.', [NAME], ['Result', 'When']),

  desk('threat-events', 'Threat events', 'threat', 'Recorded threat events for this account. Empty stays empty.', [NAME], ['Severity', 'When']),
  desk('threat-indicators', 'Indicators', 'threat', 'IP, domain, and hash indicators.', [NAME], ['Type', 'Source']),
  desk('threat-reports', 'Threat reports', 'threat', 'Analyst report records.', [NAME], ['Published', 'Status']),
  desk('threat-requirements', 'Intelligence requirements', 'threat', 'Priority intelligence topics for this account.', [NAME], ['Topic', 'Status']),

  desk('cache', 'Cache', 'delivery', 'Cache policy and purge records. /c/<policy>/ caches a public origin here.', [NAME, HOST], ['TTL', 'Origin'], '/portal/cloud/cdn'),
  desk('speed', 'Speed', 'delivery', 'Optimization settings recorded for a hostname.', [HOST], ['Minify', 'Compression']),
  desk('cache-rules', 'Cache rules', 'delivery', 'Per-path cache rule records.', [NAME, HOST], ['Match', 'TTL']),
  desk('waiting-room', 'Waiting Room', 'delivery', 'Queue-at-edge waiting room records.', [NAME, HOST], ['Capacity', 'Status']),
  desk('argo', 'Smart routing', 'delivery', 'Routing preference records. This is not a global anycast claim.', [HOST], ['Mode', 'Status']),

  desk('snippets', 'Snippets', 'reusability', 'Reusable request snippets.', [NAME], ['Language', 'Updated']),
  desk('lists', 'Lists', 'reusability', 'Reusable hostname, IP, or ASN lists.', [NAME], ['Items', 'Kind']),
  desk('ip-lists', 'IP lists', 'reusability', 'Reusable IP allow and block lists.', [NAME], ['Entries', 'Updated']),
  desk('shared-rules', 'Shared rulesets', 'reusability', 'Rulesets reused across desks.', [NAME], ['Rules', 'Attached']),
  desk('templates', 'Templates', 'reusability', 'Desk templates for workers, pages, and policies.', [NAME], ['Kind', 'Updated']),

  desk('integration-apps', 'Apps', 'integrations', 'Installed modules on this account.', [NAME], ['Status'], '/portal/marketplace'),
  desk('oss-stack', 'Open-source stack', 'integrations', 'Optional adapters and their probe status.', [NAME], ['Adapter', 'Reachable'], '/portal/opensource'),
  desk('webhooks', 'Webhooks', 'integrations', 'Outbound webhook endpoints.', [NAME], ['URL', 'Last delivery']),
  desk('log-export', 'Log export', 'integrations', 'Log export destinations.', [NAME], ['Destination', 'Status']),

  desk('profile', 'Profile', 'settings', 'Account profile, MFA, and API keys.', [NAME], ['MFA', 'Passkeys'], '/portal/profile'),
  desk('members', 'Members', 'settings', 'Organization members and roles.', [NAME], ['Role', 'Status'], '/portal/organization'),
  desk('api-tokens', 'API tokens', 'settings', 'Account API keys.', [NAME], ['Scopes', 'Last used'], '/portal/account/api-tokens'),
  desk('audit-log', 'Audit log', 'settings', 'Account mutation history.', [NAME], ['Actor', 'When']),
  desk('preferences', 'Preferences', 'settings', 'Portal display and notification preferences.', [NAME], ['Theme', 'Locale']),
  desk('access-settings', 'Access settings', 'settings', 'Sign-in and session controls.', [NAME], ['Sessions'], '/portal/access'),

  desk('ent-zt', 'Advanced Zero Trust', 'enterprise', 'Enterprise Zero Trust controls on top of the standard Access desk.', [NAME], ['Policy', 'Sessions'], '/portal/enterprise/zero-trust'),
  desk('ent-rules', 'Custom rules at scale', 'enterprise', 'Bulk custom security and delivery rules for enterprise accounts.', [NAME], ['Match', 'Action'], '/portal/enterprise/rules'),
  desk('ent-network', 'Dedicated networking', 'enterprise', 'Dedicated network attachments recorded for this enterprise account.', [NAME, HOST], ['Site', 'Status'], '/portal/enterprise/networking'),
  desk('ent-sla', 'SLA dashboard', 'enterprise', 'Support clocks and breach rows from this account ticket history.', [NAME], ['First response', 'Resolved'], '/portal/enterprise/sla'),
  desk('ent-audit', 'Audit exports', 'enterprise', 'Export account mutation history for enterprise review.', [NAME], ['Range', 'Rows'], '/portal/enterprise/audit'),
  desk('ent-support', 'Priority support', 'enterprise', 'Priority support controls and ticket routing for enterprise accounts.', [NAME], ['Priority', 'Queue'], '/portal/enterprise/support'),
  desk('ent-config', 'Enterprise configurations', 'enterprise', 'Account-level enterprise configuration records.', [NAME], ['Key', 'Updated'], '/portal/enterprise/configurations'),
];

export function catalogGroup(id: string) {
  return CATALOG_GROUPS.find((group) => group.id === id) || null;
}

export function catalogServicesFor(group: CatalogGroupId) {
  return CATALOG_SERVICES.filter((service) => service.group === group);
}

export function catalogServiceById(id: string) {
  return CATALOG_SERVICES.find((service) => service.id === id) || null;
}

export function catalogServiceByHref(href: string) {
  const path = href.replace(/\/+$/, '') || '/';
  return CATALOG_SERVICES.find((service) => service.href.replace(/\/+$/, '') === path) || null;
}

export function inventoryKinds() {
  return CATALOG_SERVICES.filter((service) => service.inventoryKind).map((service) => service.inventoryKind as string);
}

export function sanitizeCatalogName(raw: unknown): string | null {
  const name = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (name.length < 2 || name.length > 63) return null;
  return name;
}
