/**
 * Single source of truth for admin navigation + Backend desk modules.
 * layout-client maps `id` → Lucide icons; overview/backend use manages text.
 */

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
    title: 'Main',
    items: [
      { id: 'overview', href: '/admin/overview/', label: 'Overview', manages: 'Daily work queues, live counts, and module desk' },
      { id: 'apps', href: '/admin/apps/', label: 'Platform apps', manages: 'Enable/disable Odoo-class modules' },
      { id: 'sync', href: '/admin/sync/', label: 'Catalog sync', manages: 'Sync apps, plans, modules, and download packs' },
      { id: 'referrals', href: '/admin/referrals/', label: 'Referrals', manages: 'Credit customer referral rewards' },
      { id: 'backend', href: '/admin/backend/', label: 'Backend', manages: 'Full operating desk by area' },
      { id: 'orders', href: '/admin/orders/', label: 'Orders', manages: 'Approve, provision, and refund purchases', badgeable: true },
      { id: 'services', href: '/admin/services/', label: 'Services', manages: 'Provisioned servers and credential delivery', badgeable: true },
      {
        id: 'hosting-power',
        href: '/admin/hosting-power/',
        label: 'Service power ops',
        manages: 'Staff inventory of hosting services, fulfillment mode, and adapter power status without customer passwords',
      },
    ],
  },
  {
    title: 'Execution Plane & AI Safety',
    items: [
      { id: 'approval-queue', href: '/admin/approval-queue/', label: 'Tier 3 Approvals', manages: 'Dual-control queue for critical actions', badgeable: true },
      { id: 'actions', href: '/admin/actions/', label: 'Audit Trail & Gateway', manages: 'Action gateway trail and intent tests' },
      {
        id: 'orchestration',
        href: '/admin/orchestration/',
        label: 'Orchestration outbox',
        manages: 'Postgres job queue (order.post_claim) — process / inspect stuck jobs',
      },
      { id: 'connectors', href: '/admin/connectors/', label: 'Connector registry', manages: 'Universal connector registry + health' },
      { id: 'sops', href: '/admin/sops/', label: 'SOPs & runbooks', manages: 'Platform runbooks synced to registry + DB' },
      { id: 'terminal', href: '/admin/terminal/', label: 'System terminal', manages: 'Audited health, mail, console, and API commands' },
    ],
  },
  {
    title: 'Compute & Edge',
    items: [
      { id: 'workers', href: '/admin/workers/', label: 'Edge Workers', manages: 'Staff inventory of customer workers, planned routes, and stored source sizes' },
      { id: 'pages', href: '/admin/pages/', label: 'VaultPages', manages: 'Staff inventory of customer Pages projects, git remotes, and stored hostnames' },
      { id: 'containers', href: '/admin/containers/', label: 'Containers', manages: 'Staff inventory of customer namespaces, stored images, and orchestrator probe status without kubeconfigs' },
      { id: 'tunnels', href: '/admin/tunnels/', label: 'VaultTunnels', manages: 'Staff inventory of customer tunnels, planned hostnames, and FRP probe status without tokens' },
      {
        id: 'cdn',
        href: '/admin/cdn/',
        label: 'VaultCDN',
        manages: 'Staff inventory of customer CDN policies, stored cache TTL, and adapter status without a live edge push',
      },
      {
        id: 'waf',
        href: '/admin/waf/',
        label: 'VaultWAF',
        manages: 'Staff inventory of customer WAF policies, stored detect/block ruleset metadata, and adapter status without hits or blocked-attack counts',
      },
      {
        id: 'onion',
        href: '/admin/onion/',
        label: 'Onion hosting',
        manages: 'Staff record provisioned .onion hostnames and legal statuses',
      },
    ],
  },
  {
    title: 'Data & Network',
    items: [
      { id: 'storage', href: '/admin/storage/', label: 'VaultR2 Storage', manages: 'Staff inventory of customer buckets and object keys' },
      { id: 'databases', href: '/admin/databases/', label: 'Managed DB', manages: 'Staff inventory of customer databases, pending hosts, and issued connection metadata without passwords' },
      { id: 'kv', href: '/admin/kv/', label: 'VaultKV', manages: 'Staff inventory of customer namespaces and stored keys; values open only on detail' },
      { id: 'queues', href: '/admin/queues/', label: 'VaultQueues', manages: 'Staff inventory of customer queues, stored limits, and broker probe status without message payloads' },
      { id: 'dns', href: '/admin/dns/', label: 'DNS Zones', manages: 'Staff inventory of customer zones, stored records, and PowerDNS probe status without API keys' },
      { id: 'dns-records', href: '/admin/dns-records/', label: 'DNS Records', manages: 'Same DNS inventory desk, records view of stored customer rows' },
      {
        id: 'subdomains',
        href: '/admin/subdomains/',
        label: 'Platform subdomains',
        manages: 'Canonical portal/api/admin hosts + DNS inventory for elsxglobal.com',
      },
    ],
  },
  {
    title: 'AI & Security',
    items: [
      {
        id: 'ai-governance',
        href: '/admin/ai-governance/',
        label: 'AI Gateway',
        manages: 'Staff inventory of AI providers with masked keys, stored model ids, and honest LiteLLM probe status',
      },
      {
        id: 'security',
        href: '/admin/security/',
        label: 'Security rules',
        manages: 'Account security rule dump — not a live edge WAF console',
      },
      { id: 'cloud', href: '/admin/cloud/', label: 'Fleet Overview', manages: 'Live resource counts across cloud products' },
    ],
  },
  {
    title: 'Catalog',
    items: [
      { id: 'plans', href: '/admin/plans/', label: 'Hosting Plans', manages: 'Catalog prices and features' },
      { id: 'addons', href: '/admin/addons/', label: 'Add-ons', manages: 'Optional products' },
      { id: 'coupons', href: '/admin/coupons/', label: 'Coupons', manages: 'Discount codes' },
    ],
  },
  {
    title: 'Licensed products',
    items: [
      {
        id: 'analytics',
        href: '/admin/analytics/',
        label: 'VaultAnalytics',
        manages: 'First-party product analytics sites and event counts',
      },
      {
        id: 'vdr',
        href: '/admin/vdr/',
        label: 'VaultVDR',
        manages: 'First-party data-room inventory, watermark, and NDA status',
      },
      {
        id: 'deal-rooms',
        href: '/admin/deal-rooms/',
        label: 'Deal rooms',
        manages: 'Create / close / archive deal rooms (inventory + status)',
      },
      {
        id: 'licenses',
        href: '/admin/licenses/',
        label: 'Module licenses',
        manages: 'Expiry, tier, seats, and white-label flags for every licensed product',
      },
    ],
  },
  {
    title: 'Customers',
    items: [
      { id: 'users', href: '/admin/users/', label: 'Users', manages: 'Invite customers, inspect 360, suspend, password reset' },
      {
        id: 'staff',
        href: '/admin/staff/',
        label: 'Staff roster',
        manages: 'Assign / revoke admin roles via app_metadata',
      },
      {
        id: 'access',
        href: '/admin/access/',
        label: 'Access matrix',
        manages: 'What each staff role can open and change',
      },
      { id: 'lifecycle', href: '/admin/lifecycle/', label: 'Customer lifecycle', manages: 'Where each customer is in the journey' },
      { id: 'iam', href: '/admin/iam/', label: 'Identity & PAM', manages: 'Entity access and time-boxed privilege' },
      { id: 'tickets', href: '/admin/tickets/', label: 'Support', manages: 'Tickets and replies', badgeable: true },
      {
        id: 'macros',
        href: '/admin/macros/',
        label: 'Support macros',
        manages: 'Reply templates for the tickets desk',
      },
      { id: 'invoices', href: '/admin/invoices/', label: 'Invoices', manages: 'Invoice status and GST source rows', badgeable: true },
      {
        id: 'credit-notes',
        href: '/admin/credit-notes/',
        label: 'Credit notes',
        manages: 'Exceptional refund credit-note desk',
      },
    ],
  },
  {
    title: 'Finance',
    items: [
      { id: 'billing', href: '/admin/billing/', label: 'Billing & Resellers', manages: 'Subscriptions, credits, resellers, tax export' },
      {
        id: 'usage',
        href: '/admin/usage/',
        label: 'Usage metering',
        manages: 'Run collectors, dry-run/commit unbilled usage invoices',
      },
      { id: 'partners', href: '/admin/partners/', label: 'Partners & resellers', manages: 'Review applications, authorize offices, suspend resellers, record payouts, and work infra/delivery queues' },
      {
        id: 'brand',
        href: '/admin/brand/',
        label: 'Brand review',
        manages: 'Read-only reseller co-brand kit review (no MoR domains)',
      },
      { id: 'quotes', href: '/admin/quotes/', label: 'Sales quotes', manages: 'Lead → quote → checkout links' },
      {
        id: 'marketplace',
        href: '/admin/marketplace/',
        label: 'App Store',
        manages: 'Marketplace listings, review/publish, private offers',
      },
      {
        id: 'opensource',
        href: '/admin/opensource/',
        label: 'OSS integrations',
        manages: 'VaultVDR adapters and collaboration slots',
      },
      { id: 'retainers', href: '/admin/retainers/', label: 'Retainer hours', manages: 'Burn engineering hours on retainer ledgers' },
      { id: 'payments', href: '/admin/payments/', label: 'Transactions', manages: 'Payment records' },
      { id: 'leads', href: '/admin/leads/', label: 'Leads', manages: 'Inbound sales leads (local table — not a live Odoo pull)' },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'activity', href: '/admin/activity/', label: 'Ops Activity Log', manages: 'Staff actions' },
      { id: 'emails', href: '/admin/emails/', label: 'Mail desk', manages: 'Templates, compose, outbox, suppressions, and send log' },
      { id: 'settings-payment', href: '/admin/settings-payment/', label: 'Payment Settings', manages: 'Razorpay keys and webhook secret' },
      { id: 'settings-provisioning', href: '/admin/settings-provisioning/', label: 'Provisioning', manages: 'Panel and hypervisor credentials' },
      { id: 'settings-integrations', href: '/admin/settings-integrations/', label: 'Integrations', manages: 'Third-party connection values' },
      { id: 'settings-nodes', href: '/admin/settings-nodes/', label: 'Nodes & Servers', manages: 'Hypervisors and connection tests' },
      { id: 'settings-site', href: '/admin/settings-site/', label: 'Site Settings', manages: 'Organization profile and purchase switch' },
      { id: 'settings-platform', href: '/admin/settings-platform/', label: 'Email & API', manages: 'SMTP, PostgREST reload, console URL' },
    ],
  },
];
