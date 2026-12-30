/**
 * Single source of truth for admin navigation + Backend desk modules.
 * layout-client maps `id` → Lucide icons; overview/backend use manages text.
 */

import { catalogAdminNavItems } from '@/lib/admin/catalogDesk';

export type AdminNavItem = {
  id: string;
  href: string;
  label: string;
  manages: string;
  /** Show numeric badge slot (filled live in layout). */
  badgeable?: boolean;
};

export type AdminNavSection = {
  title: string;
  items: AdminNavItem[];
};

export const ADMIN_NAV: AdminNavSection[] = [
  {
    title: 'Command',
    items: [
      { id: 'overview', href: '/admin/overview/', label: 'Overview', manages: 'Daily work queues, live counts, and module desk' },
      { id: 'daily-ops', href: '/admin/daily-ops/', label: 'Daily operations', manages: 'Renewals, collections, staff tasks, incidents, and daily jobs' },
      { id: 'backend', href: '/admin/backend/', label: 'All desks', manages: 'Full operating desk by area' },
      { id: 'approval-queue', href: '/admin/approval-queue/', label: 'Approvals', manages: 'Dual-control queue for critical actions', badgeable: true },
      { id: 'actions', href: '/admin/actions/', label: 'Action gateway', manages: 'Action gateway trail and intent tests' },
      { id: 'activity', href: '/admin/activity/', label: 'Activity log', manages: 'Staff actions' },
      { id: 'logs', href: '/admin/logs/', label: 'Log explorer', manages: 'Security, billing, domain, job, and email logs in one search' },
      { id: 'notifications', href: '/admin/notifications/', label: 'Notifications', manages: 'Live billing, security, system, and SLA events', badgeable: true },
      { id: 'models', href: '/admin/models/', label: 'Models', manages: 'IR-model registry for platform entities' },
    ],
  },
  {
    title: 'Customers',
    items: [
      { id: 'users', href: '/admin/users/', label: 'Users', manages: 'Invite customers, inspect 360, suspend, password reset', badgeable: true },
      { id: 'onboarding', href: '/admin/onboarding/', label: 'Manual onboarding', manages: 'Master-only account create and identity correction' },
      { id: 'lifecycle', href: '/admin/lifecycle/', label: 'Lifecycle', manages: 'Where each customer is in the journey' },
      { id: 'tickets', href: '/admin/tickets/', label: 'Support', manages: 'Tickets and replies', badgeable: true },
      { id: 'macros', href: '/admin/macros/', label: 'Support macros', manages: 'Reply templates for the tickets desk' },
      { id: 'leads', href: '/admin/leads/', label: 'Leads', manages: 'Inbound sales leads (local table — not a live Odoo pull)' },
    ],
  },
  {
    title: 'Commerce',
    items: [
      { id: 'orders', href: '/admin/orders/', label: 'Orders', manages: 'Approve, provision, and refund purchases', badgeable: true },
      { id: 'services', href: '/admin/services/', label: 'Services', manages: 'Provisioned servers and credential delivery', badgeable: true },
      { id: 'hosting-power', href: '/admin/hosting-power/', label: 'Service power', manages: 'Staff inventory of hosting services, fulfillment mode, and adapter power status without customer passwords' },
      { id: 'domains', href: '/admin/domains/', label: 'Domain operations', manages: 'NameSilo lock, nameservers, auth-code email, sync, staff transfer submit, issued and renewal dates' },
      { id: 'invoices', href: '/admin/invoices/', label: 'Invoices', manages: 'Invoice status and GST source rows', badgeable: true },
      { id: 'credit-notes', href: '/admin/credit-notes/', label: 'Credit notes', manages: 'Exceptional refund credit-note desk' },
      { id: 'payments', href: '/admin/payments/', label: 'Transactions', manages: 'Payment records' },
      { id: 'billing', href: '/admin/billing/', label: 'Billing', manages: 'Subscriptions, credits, resellers, tax export' },
      { id: 'usage', href: '/admin/usage/', label: 'Usage metering', manages: 'Run collectors, dry-run/commit unbilled usage invoices' },
      { id: 'quotes', href: '/admin/quotes/', label: 'Sales quotes', manages: 'Lead → quote → checkout links' },
      { id: 'plans', href: '/admin/plans/', label: 'Hosting plans', manages: 'Catalog prices and features' },
      { id: 'addons', href: '/admin/addons/', label: 'Add-ons', manages: 'Optional products' },
      { id: 'coupons', href: '/admin/coupons/', label: 'Coupons', manages: 'Discount codes' },
      { id: 'retainers', href: '/admin/retainers/', label: 'Retainer hours', manages: 'Burn engineering hours on retainer ledgers' },
    ],
  },
  {
    title: 'Partners',
    items: [
      { id: 'partners', href: '/admin/partners/', label: 'Partners & resellers', manages: 'Review applications, authorize offices, suspend resellers, record payouts, and work infra/delivery queues' },
      { id: 'brand', href: '/admin/brand/', label: 'Brand review', manages: 'Read-only reseller co-brand kit review (no MoR domains)' },
      { id: 'referrals', href: '/admin/referrals/', label: 'Referrals', manages: 'Credit customer referral rewards' },
    ],
  },
  {
    title: 'Cloud inventory',
    items: [
      { id: 'cloud', href: '/admin/cloud/', label: 'Fleet overview', manages: 'Live resource counts across cloud products' },
      { id: 'workers', href: '/admin/workers/', label: 'Edge Workers', manages: 'Staff inventory of customer workers, planned routes, and stored source sizes' },
      { id: 'pages', href: '/admin/pages/', label: 'VaultPages', manages: 'Staff inventory of customer Pages projects, git remotes, and stored hostnames' },
      { id: 'containers', href: '/admin/containers/', label: 'Containers', manages: 'Staff inventory of customer namespaces, stored images, and orchestrator probe status without kubeconfigs' },
      { id: 'tunnels', href: '/admin/tunnels/', label: 'Tunnels', manages: 'Staff inventory of customer tunnels, planned hostnames, and FRP probe status without tokens' },
      { id: 'cdn', href: '/admin/cdn/', label: 'CDN policies', manages: 'Staff inventory of customer CDN policies, stored cache TTL, and adapter status without a live edge push' },
      { id: 'waf', href: '/admin/waf/', label: 'WAF policies', manages: 'Staff inventory of customer WAF policies, stored detect/block ruleset metadata, and adapter status without hits or blocked-attack counts' },
      { id: 'onion', href: '/admin/onion/', label: 'Onion hosting', manages: 'Staff record provisioned .onion hostnames and legal statuses' },
      { id: 'storage', href: '/admin/storage/', label: 'Object storage', manages: 'Staff inventory of customer buckets and object keys' },
      { id: 'databases', href: '/admin/databases/', label: 'Managed DB', manages: 'Staff inventory of customer databases, pending hosts, and issued connection metadata without passwords' },
      { id: 'kv', href: '/admin/kv/', label: 'KV', manages: 'Staff inventory of customer namespaces and stored keys; values open only on detail' },
      { id: 'queues', href: '/admin/queues/', label: 'Queues', manages: 'Staff inventory of customer queues, stored limits, and broker probe status without message payloads' },
      { id: 'dns', href: '/admin/dns/', label: 'DNS zones', manages: 'Staff inventory of customer zones, stored records, and PowerDNS probe status without API keys' },
      { id: 'dns-records', href: '/admin/dns-records/', label: 'DNS records', manages: 'Same DNS inventory desk, records view of stored customer rows' },
      { id: 'subdomains', href: '/admin/subdomains/', label: 'Platform hosts', manages: 'Canonical portal/api/admin hosts + DNS inventory for elsxglobal.com' },
      { id: 'ai-governance', href: '/admin/ai-governance/', label: 'AI gateway', manages: 'Staff inventory of AI providers with masked keys, stored model ids, and honest LiteLLM probe status' },
      { id: 'security', href: '/admin/security/', label: 'Security rules', manages: 'Account security rule dump — not a live edge WAF console' },
    ],
  },
  {
    title: 'Catalog desks',
    items: catalogAdminNavItems(),
  },
  {
    title: 'Licensed products',
    items: [
      { id: 'analytics', href: '/admin/analytics/', label: 'Analytics', manages: 'First-party product analytics sites and event counts' },
      { id: 'vdr', href: '/admin/vdr/', label: 'Data rooms', manages: 'First-party VaultVDR data-room inventory, watermark, and NDA status' },
      { id: 'deal-rooms', href: '/admin/deal-rooms/', label: 'Deal rooms', manages: 'Create / close / archive deal rooms (inventory + status)' },
      { id: 'licenses', href: '/admin/licenses/', label: 'Module licenses', manages: 'Expiry, tier, seats, and white-label flags for every licensed product' },
      { id: 'marketplace', href: '/admin/marketplace/', label: 'App Store', manages: 'Marketplace listings, review/publish, private offers' },
      { id: 'opensource', href: '/admin/opensource/', label: 'OSS integrations', manages: 'VaultVDR adapters and collaboration slots' },
      { id: 'apps', href: '/admin/apps/', label: 'Platform apps', manages: 'Enable/disable first-party modules' },
      { id: 'sync', href: '/admin/sync/', label: 'Catalog sync', manages: 'Sync platform apps and catalog plans from the registry' },
    ],
  },
  {
    title: 'Staff & access',
    items: [
      { id: 'staff', href: '/admin/staff/', label: 'Staff roster', manages: 'Assign / revoke admin roles via app_metadata' },
      { id: 'access', href: '/admin/access/', label: 'Access matrix', manages: 'What each staff role can open and change' },
      { id: 'iam', href: '/admin/iam/', label: 'Identity & PAM', manages: 'Entity access and time-boxed privilege' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { id: 'orchestration', href: '/admin/orchestration/', label: 'Job outbox', manages: 'Postgres job queue (order.post_claim) — process / inspect stuck jobs' },
      { id: 'connectors', href: '/admin/connectors/', label: 'Connectors', manages: 'Universal connector registry + health' },
      { id: 'sops', href: '/admin/sops/', label: 'Runbooks', manages: 'Platform runbooks synced to registry + DB' },
      { id: 'terminal', href: '/admin/terminal/', label: 'System terminal', manages: 'Audited health, mail, console, and API commands' },
      { id: 'emails', href: '/admin/emails/', label: 'Mail desk', manages: 'Templates, compose, outbox, suppressions, send log, and mailbox inventory' },
      { id: 'allocations', href: '/admin/allocations/', label: 'Allocations', manages: 'Grant, override, and revoke resource quotas with audit' },
      { id: 'automation', href: '/admin/automation/', label: 'Automation', manages: 'Event, condition, and action rules' },
      { id: 'ops', href: '/admin/ops/', label: 'Ops health', manages: 'Database, API, bus, queue, and cron visibility' },
    ],
  },
  {
    title: 'Settings',
    items: [
      { id: 'settings-site', href: '/admin/settings-site/', label: 'Site', manages: 'Organization profile and purchase switch' },
      { id: 'settings-payment', href: '/admin/settings-payment/', label: 'Payments', manages: 'Razorpay keys and webhook secret' },
      { id: 'settings-platform', href: '/admin/settings-platform/', label: 'Email & API', manages: 'SMTP, PostgREST reload, console URL' },
      { id: 'settings-provisioning', href: '/admin/settings-provisioning/', label: 'Provisioning', manages: 'Panel and hypervisor credentials' },
      { id: 'settings-nodes', href: '/admin/settings-nodes/', label: 'Nodes', manages: 'Hypervisors and connection tests' },
      { id: 'settings-integrations', href: '/admin/settings-integrations/', label: 'Integrations', manages: 'Third-party connection values' },
      { id: 'settings-access', href: '/admin/settings-access/', label: 'Access rates', manages: 'Master-only RPM, seat, and usage caps' },
    ],
  },
];
