// lib/data/cloud-pricing.ts
// Marketing/checkout presentation layer for cloud SKUs.
// BILLING SSOT = lib/platform/plan-registry.ts (paise). Keep monthlyPrice in sync with
// price_monthly_paise / 100. Run node tools/sync-plans.mjs --check after registry edits.

export interface PricingTier {
  id: string;           // plan ID — matches hosting_plans table
  name: string;         // 'Free' | 'Starter' | 'Pro' | 'Business' | 'Enterprise'
  monthlyPrice: number; // ₹/mo (0 = free)
  annualPrice: number;  // ₹/mo billed annually (usually 20% off monthly)
  highlighted?: boolean; // show as recommended
  description: string;
  features: string[];
  limits: Record<string, string>; // { requests: '100K/day', storage: '10GB', etc }
  cta: string;          // button label
  ctaPlanId?: string;   // plan ID for checkout URL (/vaulthost/checkout?plan=ctaPlanId)
}

export interface ProductPricing {
  productId: string;   // 'workers' | 'storage' | 'ai-gateway' | etc
  productName: string;
  tagline: string;
  billingNote: string; // 'Pay as you go' | 'Monthly subscription' etc
  vsCompetitors: { name: string; price: string; note: string }[];
  tiers: PricingTier[];
}

export const CLOUD_PRICING: Record<string, ProductPricing> = {
  workers: {
    productId: 'workers',
    productName: 'VaultWorkers',
    tagline: 'Store worker inventory on the account. Runtime status is reported on the desk.',
    billingNote: 'Monthly INR subscription from the plan registry',
    vsCompetitors: [],
    tiers: [
      {
        id: 'workers-starter',
        name: 'Starter',
        monthlyPrice: 499,
        annualPrice: 419,
        description: 'Paid worker inventory for production pilots — no free forever tier.',
        features: [
          'Worker name, route, and source',
          'Inventory suspend and resume',
          'Runtime status on the desk',
          'Paid plan required to create',
          'Email support',
        ],
        limits: { inventory: 'Account scoped', runtime: 'Reported on desk', locations: 'Not published' },
        cta: 'Get Started',
        ctaPlanId: 'workers-starter',
      },
      {
        id: 'workers-pro',
        name: 'Pro',
        // Prices must match plan-registry (paise → INR)
        monthlyPrice: 699,
        annualPrice: 559,
        highlighted: true,
        description: 'Worker inventory for growing teams. A global isolate fleet is not claimed.',
        features: [
          'More worker records',
          'Stored source and planned route',
          'Inventory suspend and resume',
          'Runtime status on the desk',
          'Priority email & ticket support',
        ],
        limits: { inventory: 'Account scoped', runtime: 'Reported on desk', bindings: 'Not claimed' },
        cta: 'Get Started',
        ctaPlanId: 'workers-pro',
      },
      {
        id: 'workers-business',
        name: 'Business',
        monthlyPrice: 2499,
        annualPrice: 1999,
        description: 'Larger worker inventory with local engineering support (SLA target per claims registry).',
        features: [
          'Larger worker inventory',
          'Stored source and planned route',
          'Runtime status on the desk',
          '99.9% SLA target (claims registry)',
          'Local engineering support',
        ],
        limits: { inventory: 'Account scoped', runtime: 'Reported on desk', support: 'Ticket review' },
        cta: 'Get Started',
        ctaPlanId: 'workers-business',
      },
    ],
  },

  storage: {
    productId: 'storage',
    productName: 'VaultStorage',
    tagline: 'Account buckets on this deployment’s file store. Adapter status is reported on the desk.',
    billingNote: 'Predictable INR storage pricing from the plan registry',
    vsCompetitors: [],
    tiers: [
      {
        id: 'storage-starter',
        name: 'Starter',
        monthlyPrice: 299,
        annualPrice: 249,
        description: 'Paid account storage on this deployment for production starters.',
        features: [
          '25GB quota label',
          'Account-scoped buckets',
          'Portal upload and download',
          'Region names are inventory labels',
          'Email support',
        ],
        limits: { storage: '25GB', adapter: 'Reported on desk', access: 'Owner only' },
        cta: 'Get Started',
        ctaPlanId: 'storage-starter',
      },
      {
        id: 'storage-pro',
        name: 'Pro',
        monthlyPrice: 499,
        annualPrice: 399,
        highlighted: true,
        description: 'Production account storage on this deployment.',
        features: [
          '100GB quota label from the plan registry',
          'Account-scoped buckets',
          'Portal upload and download',
          'Adapter status on the desk',
          'Priority email support',
        ],
        limits: { storage: '100GB', adapter: 'Reported on desk', access: 'Owner only' },
        cta: 'Get Started',
        ctaPlanId: 'storage-pro',
      },
      {
        id: 'storage-business',
        name: 'Business',
        monthlyPrice: 1999,
        annualPrice: 1599,
        description: 'Larger account storage quota on this deployment.',
        features: [
          '1TB quota label from the plan registry',
          'Account-scoped buckets',
          'Portal upload and download',
          'Region names are inventory labels',
          'Priority support',
        ],
        limits: { storage: '1TB', adapter: 'Reported on desk', access: 'Owner only' },
        cta: 'Get Started',
        ctaPlanId: 'storage-business',
      },
    ],
  },

  'ai-gateway': {
    productId: 'ai-gateway',
    productName: 'VaultAI Gateway',
    tagline: 'Account AI keys, usage records, and completions after a successful gateway probe.',
    billingNote: 'Monthly subscription based on request volume',
    vsCompetitors: [],
    tiers: [
      {
        id: 'ai-gateway-starter',
        name: 'Starter',
        monthlyPrice: 499,
        annualPrice: 419,
        description: 'Paid AI gateway for production routing and observability.',
        features: [
          'Account AI keys',
          'Usage records when metered',
          'Gateway probe status',
          'Playground when operational',
          'Email support',
        ],
        limits: { keys: 'Account scoped', runtime: 'Probe required', cache: 'Not published' },
        cta: 'Get Started',
        ctaPlanId: 'ai-gateway-starter',
      },
      {
        id: 'ai-gateway-pro',
        name: 'Pro',
        monthlyPrice: 999,
        annualPrice: 799,
        highlighted: true,
        description: 'AI gateway desk with honest runtime status. Cache savings are not claimed. Beta SKU.',
        features: [
          'More account AI keys',
          'Usage records when metered',
          'Gateway probe status',
          'Completions after a successful probe',
          'Priority support',
        ],
        limits: { keys: 'Account scoped', runtime: 'Probe required', cache: 'Not published' },
        cta: 'Get Started',
        ctaPlanId: 'ai-gateway-pro',
      },
    ],
  },

  inference: {
    productId: 'inference',
    productName: 'VaultAI completions',
    tagline: 'Chat completions run on the AI Gateway desk after a successful probe. There is no separate inference SKU.',
    billingNote: 'Monthly INR subscription from the AI Gateway plans in the plan registry',
    vsCompetitors: [],
    tiers: [
      {
        id: 'ai-gateway-starter',
        name: 'Starter',
        monthlyPrice: 499,
        annualPrice: 419,
        description: 'Paid AI gateway desk. Completions stay closed until the gateway probe succeeds.',
        features: [
          'Account AI keys',
          'Usage records when metered',
          'Gateway probe status',
          'Playground when operational',
          'Email support',
        ],
        limits: { keys: 'Account scoped', runtime: 'Probe required', catalog: 'Live probe only' },
        cta: 'Get Started',
        ctaPlanId: 'ai-gateway-starter',
      },
      {
        id: 'ai-gateway-pro',
        name: 'Pro',
        monthlyPrice: 999,
        annualPrice: 799,
        highlighted: true,
        description: 'AI gateway desk with honest runtime status. No inference SLA is claimed. Beta SKU.',
        features: [
          'More account AI keys',
          'Usage records when metered',
          'Gateway probe status',
          'Completions after a successful probe',
          'Priority support',
        ],
        limits: { keys: 'Account scoped', runtime: 'Probe required', catalog: 'Live probe only' },
        cta: 'Get Started',
        ctaPlanId: 'ai-gateway-pro',
      },
    ],
  },

  containers: {
    productId: 'containers',
    productName: 'VaultContainers',
    tagline: 'Namespace and workload inventory. A live orchestrator fleet is not claimed.',
    billingNote: 'Monthly INR subscription from the plan registry',
    vsCompetitors: [],
    tiers: [
      {
        id: 'containers-starter',
        name: 'Starter',
        monthlyPrice: 1499,
        annualPrice: 1199,
        description: 'Namespace inventory for small container records.',
        features: [
          'Namespace inventory',
          'Workload names and image refs',
          'Paid plan required',
          'Orchestrator status on the desk',
          'Email support',
        ],
        limits: { inventory: 'Account scoped', runtime: 'Reported on desk', fleet: 'Not claimed' },
        cta: 'Get Started',
        ctaPlanId: 'containers-starter',
      },
      {
        id: 'containers-pro',
        name: 'Pro',
        monthlyPrice: 4999,
        annualPrice: 3999,
        highlighted: true,
        description: 'More namespace inventory. A live Kubernetes fleet is not claimed.',
        features: [
          'More namespace records',
          'Workload inventory',
          'Paid plan required',
          'Orchestrator status on the desk',
          'Priority support',
        ],
        limits: { inventory: 'Account scoped', runtime: 'Reported on desk', fleet: 'Not claimed' },
        cta: 'Get Started',
        ctaPlanId: 'containers-pro',
      },
    ],
  },

  pages: {
    productId: 'pages',
    productName: 'VaultPages',
    tagline: 'Pages project inventory. Creating a project does not publish a CDN site.',
    billingNote: 'Monthly INR subscription from the plan registry',
    vsCompetitors: [],
    tiers: [
      {
        id: 'pages-starter',
        name: 'Starter',
        monthlyPrice: 1490,
        annualPrice: 1260,
        description: 'Pages project inventory. A global CDN deploy is not claimed.',
        features: [
          'Pages project inventory',
          'Stored git remote and branch',
          'Optional stored hostname',
          'Builder status on the desk',
          'Email support',
        ],
        limits: { inventory: 'Account scoped', preview: 'Not invented', cdn: 'Not claimed' },
        cta: 'Get Started',
        ctaPlanId: 'pages-starter',
      },
    ],
  },

  database: {
    productId: 'database',
    productName: 'Managed Databases',
    tagline: 'PostgreSQL and MySQL inventory on the account. Host details appear after assignment.',
    billingNote: 'INR from the plan registry. Tax follows buyer country at checkout. Creates need a paid plan on the same login.',
    vsCompetitors: [],
    tiers: [
      {
        id: 'db-starter',
        name: 'Starter',
        monthlyPrice: 999,
        annualPrice: 799,
        description: 'Account inventory for a PostgreSQL or MySQL instance request.',
        features: [
          'Catalog: 1 vCPU / 2 GB RAM labels',
          '20 GB storage label',
          'PostgreSQL 17 or MySQL 8 request',
          'Pending until a host is recorded',
          'Email support',
        ],
        limits: { storage: '20 GB label', engines: 'Postgres / MySQL', query: 'Not attached' },
        cta: 'Get Started',
        ctaPlanId: 'db-starter',
      },
      {
        id: 'db-pro',
        name: 'Pro',
        monthlyPrice: 2999,
        annualPrice: 2399,
        highlighted: true,
        description: 'Larger catalog size for a production database inventory record.',
        features: [
          'Catalog: 2 vCPU / 8 GB RAM labels',
          '100 GB storage label',
          'PostgreSQL 17 or MySQL 8 request',
          'Host and port after assignment',
          'Priority support',
        ],
        limits: { storage: '100 GB label', engines: 'Postgres / MySQL', query: 'Not attached' },
        cta: 'Get Started',
        ctaPlanId: 'db-pro',
      },
      {
        id: 'db-enterprise',
        name: 'Enterprise',
        monthlyPrice: 7999,
        annualPrice: 6399,
        description: 'Largest catalog size for a managed database inventory record.',
        features: [
          'Catalog: 8 vCPU / 32 GB RAM labels',
          '500 GB storage label',
          'PostgreSQL 17 or MySQL 8 request',
          'Inventory region labels',
          'Priority support',
        ],
        limits: { storage: '500 GB label', engines: 'Postgres / MySQL', query: 'Not attached' },
        cta: 'Get Started',
        ctaPlanId: 'db-enterprise',
      },
    ],
  },

  queues: {
    productId: 'queues',
    productName: 'VaultQueues',
    tagline: 'Queue inventory on the account. A live broker is not claimed.',
    billingNote: 'Monthly INR subscription from the plan registry',
    vsCompetitors: [],
    tiers: [
      {
        id: 'queues-starter',
        name: 'Starter',
        monthlyPrice: 1490,
        annualPrice: 1260,
        description: 'Queue inventory for application workloads. A live broker is not claimed.',
        features: [
          'Queue inventory',
          'Stored max length',
          'Optional failed-queue name',
          'Broker status on the desk',
          'Email support',
        ],
        limits: { inventory: 'Account scoped', broker: 'Reported on desk', lag: 'Not published' },
        cta: 'Get Started',
        ctaPlanId: 'queues-starter',
      },
    ],
  },

  kv: {
    productId: 'kv',
    productName: 'VaultKV',
    tagline: 'Account key-value namespaces. Not a globally replicated edge KV.',
    billingNote: 'Monthly operations and storage tiering with transparent INR billing',
    vsCompetitors: [],
    tiers: [
      {
        id: 'kv-starter',
        name: 'Starter',
        monthlyPrice: 990,
        annualPrice: 840,
        description: 'Account key-value namespace for application config. Not edge KV.',
        features: [
          '1 KV namespace from the plan registry',
          'Keys and values on the account',
          'Optional TTL',
          'Not a globally replicated edge KV',
          'Email support',
        ],
        limits: { reads: '100K/day', writes: '1K/day', storage: '1GB' },
        cta: 'Get Started',
        ctaPlanId: 'kv-starter',
      },
    ],
  },

  tunnel: {
    productId: 'tunnel',
    productName: 'VaultTunnel',
    tagline: 'Tunnel inventory and hashed tokens. A connector is required when ingress is configured.',
    billingNote: 'Fixed monthly INR fee per active tunnel pool',
    vsCompetitors: [],
    tiers: [
      {
        id: 'tunnel-starter',
        name: 'Starter',
        monthlyPrice: 199,
        annualPrice: 169,
        description: 'Paid starter tunnels for staging and remote access.',
        features: [
          '3 Active tunnels',
          '50GB data transfer / month',
          'HTTP & HTTPS protocols',
          'VaultTunnel subdomain',
          'Hashed token stored on the account',
        ],
        limits: { tunnels: '3 Tunnels', bandwidth: '50GB/mo', protocols: 'HTTP/HTTPS' },
        cta: 'Get Started',
        ctaPlanId: 'tunnel-starter',
      },
      {
        id: 'tunnel-pro',
        name: 'Pro',
        monthlyPrice: 299,
        annualPrice: 239,
        highlighted: true,
        description: 'Production tunnel inventory. Transfer and bandwidth are confirmed at fulfillment.',
        features: [
          '10 tunnels (TCP/UDP/HTTP)',
          'Custom subdomain',
          'Transfer confirmed at fulfillment',
          'Bandwidth class confirmed at fulfillment',
          'Priority support',
        ],
        limits: { tunnels: '10 Tunnels', bandwidth: 'Registry label', protocols: 'TCP/UDP/HTTP' },
        cta: 'Get Started',
        ctaPlanId: 'tunnel-pro',
      },
    ],
  },

  vectorize: {
    productId: 'vectorize',
    productName: 'VaultVectorize',
    tagline: 'No vector catalog SKU is published. Index capacity is not sold from this presentation layer.',
    billingNote: 'No purchasable vector SKU in the plan registry',
    vsCompetitors: [],
    tiers: [],
  },

  dns: {
    productId: 'dns',
    productName: 'VaultDNS',
    tagline: 'Authoritative zone inventory. Public resolution needs registrar delegation.',
    billingNote: 'INR from the plan registry. Tax follows buyer country at checkout. Public resolution still needs registrar delegation.',
    vsCompetitors: [],
    tiers: [
      {
        id: 'dns-starter',
        name: 'Starter',
        monthlyPrice: 990,
        annualPrice: 840,
        highlighted: true,
        description: 'Paid DNS zones for this account. Not a global anycast network.',
        features: [
          '5 authoritative zones',
          'A/AAAA/CNAME/MX/TXT',
          'API + portal console',
          'Email support',
        ],
        limits: { zones: '5 zones', records: 'Account inventory', publication: 'Registrar delegation' },
        cta: 'Get Started',
        ctaPlanId: 'dns-starter',
      },
    ],
  },

  cdn: {
    productId: 'cdn',
    productName: 'VaultCDN',
    tagline: 'CDN policy console. A live global CDN is not claimed.',
    billingNote: 'Monthly beta control-plane subscription',
    vsCompetitors: [],
    tiers: [
      {
        id: 'cdn-starter',
        name: 'Starter',
        monthlyPrice: 1499,
        annualPrice: 1274,
        highlighted: true,
        description: 'CDN control-plane SKU (beta). Not a global Anycast fleet claim.',
        features: [
          'CDN policy console',
          '1 origin / domain',
          'Cache TTL controls',
          'India support',
          'Manual edge push until adapter live',
        ],
        limits: { origins: '1', push: 'manual' },
        cta: 'Buy beta Starter',
        ctaPlanId: 'cdn-starter',
      },
      {
        id: 'cdn-pro',
        name: 'Pro',
        monthlyPrice: 4999,
        annualPrice: 4249,
        description: 'CDN Pro control plane (beta).',
        features: [
          '5 origins',
          'Custom cache keys (manual)',
          'Priority ticket queue',
          'Usage metering ready',
          'Adapter push when connector=real',
        ],
        limits: { origins: '5', push: 'manual' },
        cta: 'Buy beta Pro',
        ctaPlanId: 'cdn-pro',
      },
    ],
  },

  waf: {
    productId: 'waf',
    productName: 'VaultWAF',
    tagline: 'WAF policy console. Not a global scrubbing network until the adapter is live.',
    billingNote: 'Monthly beta control-plane subscription',
    vsCompetitors: [],
    tiers: [
      {
        id: 'waf-starter',
        name: 'Starter',
        monthlyPrice: 1999,
        annualPrice: 1699,
        highlighted: true,
        description: 'WAF control-plane SKU (beta). nginx rate-limit is not a WAF fleet.',
        features: [
          'WAF policy console',
          'OWASP Core ruleset metadata',
          'Detect or block mode',
          'Mirrors to security rules table',
          'Not a scrubbing network until adapter live',
        ],
        limits: { mode: 'detect/block', fleet: 'later' },
        cta: 'Buy beta Starter',
        ctaPlanId: 'waf-starter',
      },
    ],
  },
};

// Domain pricing
export const DOMAIN_PRICING: { tld: string; registration: number; renewal: number; transfer: number; popular?: boolean }[] = [
  { tld: '.com', registration: 899, renewal: 999, transfer: 799, popular: true },
  { tld: '.in', registration: 699, renewal: 799, transfer: 599, popular: true },
  { tld: '.io', registration: 3499, renewal: 3999, transfer: 2999, popular: true },
  { tld: '.ai', registration: 5999, renewal: 6999, transfer: 4999, popular: true },
  { tld: '.co', registration: 2499, renewal: 2999, transfer: 1999 },
  { tld: '.net', registration: 1099, renewal: 1199, transfer: 899 },
  { tld: '.org', registration: 999, renewal: 1099, transfer: 799 },
  { tld: '.dev', registration: 1299, renewal: 1499, transfer: 999, popular: true },
  { tld: '.app', registration: 1499, renewal: 1699, transfer: 1299 },
  { tld: '.cloud', registration: 1999, renewal: 2199, transfer: 1799 },
  { tld: '.tech', registration: 2999, renewal: 3499, transfer: 2499 },
  { tld: '.store', registration: 1799, renewal: 1999, transfer: 1599 },
  { tld: '.site', registration: 999, renewal: 1199, transfer: 799 },
  { tld: '.online', registration: 799, renewal: 999, transfer: 699 },
  { tld: '.info', registration: 899, renewal: 999, transfer: 699 },
];

// SSL pricing
export const SSL_PRICING = [
  { type: 'SSL DV Starter', annual: 299, description: 'Paid DV SSL request SKU from the plan registry. Not a free certificate giveaway.', issuance: 'Manual until connector is live', validation: 'Domain only', warranty: 'No published CA warranty' },
];

// Inference pay-per-token pricing
export const INFERENCE_MODEL_PRICING = [
  { model: 'Configured text model', type: 'Text / LLM', pricePerMillion: 'Quoted', context: 'Per engagement', latency: 'Not published' },
  { model: 'Configured speech model', type: 'Speech-to-Text', pricePerMillion: 'Quoted', context: 'Audio stream', latency: 'Not published' },
  { model: 'Configured image model', type: 'Image Gen', pricePerMillion: 'Quoted', context: 'Per engagement', latency: 'Not published' },
  { model: 'Configured embedding model', type: 'Embeddings', pricePerMillion: 'Quoted', context: 'Per engagement', latency: 'Not published' },
];
