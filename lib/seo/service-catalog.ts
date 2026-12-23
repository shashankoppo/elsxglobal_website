/**
 * Public service landing SSOT for VaultHost + ELSxGlobal crawlable offers.
 * New pages render from this catalog. Existing product pages still own their UI;
 * layouts pull titles, descriptions, FAQs, and JSON-LD from here.
 */

export type ServiceMaturity = 'ga' | 'beta' | 'roadmap'

export type ServiceFaq = { question: string; answer: string }

export type ServiceLanding = {
  slug: string
  path: string
  group: 'compute' | 'data' | 'network' | 'ai' | 'platform' | 'channel' | 'enterprise' | 'knowledge'
  title: string
  description: string
  keywords: string[]
  eyebrow: string
  headline: string
  intro: string
  maturity: ServiceMaturity
  honesty?: string
  features: Array<{ title: string; body: string }>
  steps: Array<{ name: string; text: string }>
  faqs: ServiceFaq[]
  primaryCta: { href: string; label: string }
  secondaryCta?: { href: string; label: string }
  related: string[]
  planId?: string
  /** When true, a dedicated App Router page is generated from this catalog. */
  catalogPage?: boolean
  /** Staff or unpublished surfaces stay crawlable-blocked. */
  noIndex?: boolean
}

const CONTACT_LINE =
  'Talk to sales at the contact page or WhatsApp from the site footer. Support uses the contact registry, never a hardcoded number on this page.'

function landing(partial: ServiceLanding): ServiceLanding {
  return partial
}

export const SERVICE_LANDINGS: readonly ServiceLanding[] = [
  landing({
    slug: 'deal-room',
    path: '/vaulthost/deal-room',
    group: 'channel',
    title: 'Deal Room and Virtual Data Room',
    description:
      'VaultHost deal rooms for diligence, proposals, and ConeShare-backed virtual data rooms. NDA gates, watermarks, and portal collaboration — not a public file dump.',
    keywords: [
      'virtual data room India',
      'deal room software',
      'VDR ConeShare',
      'due diligence data room',
      'NDA gated documents',
      'investor data room',
      'VaultHost deal room',
      'secure document room INR',
    ],
    eyebrow: 'Deal rooms',
    headline: 'Private rooms for diligence, proposals, and investor packs',
    intro:
      'Open a deal room from the portal after sign-in. Share files with named parties, keep an audit trail, and bind ConeShare VDR when the paid entitlement is on the account. Public pages never list customer documents.',
    maturity: 'ga',
    honesty:
      'ConeShare VDR is a beta connector. Watermarks, NDA gates, and page analytics depend on that adapter being configured. Staff create and close rooms from Admin → Deal rooms.',
    features: [
      { title: 'Named access', body: 'Rooms belong to signed-in accounts. Guests do not browse other tenants.' },
      { title: 'VDR bind', body: 'ConeShare VDR is the self-hosted DocSend-style path when the listing is enabled.' },
      { title: 'Reseller and partner use', body: 'Partner settings can notify on deal-room activity. Reseller office stays separate from customer rooms.' },
    ],
    steps: [
      { name: 'Create an account', text: 'Sign up at the portal, then open Deal rooms.' },
      { name: 'Create a room', text: 'Name the room and invite the parties who should see the pack.' },
      { name: 'Bind VDR if required', text: 'Purchase the VDR plan and enable the ConeShare module when you need watermarked viewing.' },
    ],
    faqs: [
      {
        question: 'Is the deal room a public download page?',
        answer: 'No. Documents stay behind portal authentication. This landing page only explains the product.',
      },
      {
        question: 'Do you claim ISO 27001 certification for the VDR?',
        answer: 'No. Wording stays ISO 27001-aligned. ConeShare is a self-hosted connector, not a certified third-party vault.',
      },
    ],
    primaryCta: { href: '/portal/signup/?redirect=/portal/deal-room/', label: 'Open a deal room' },
    secondaryCta: { href: '/contact/', label: 'Ask sales' },
    related: ['/vaulthost/security', '/vaulthost/reseller', '/sops', '/manuals'],
    planId: 'vdr-coneshare-starter',
    catalogPage: true,
  }),
  landing({
    slug: 'cdn',
    path: '/vaulthost/cdn',
    group: 'network',
    title: 'VaultCDN Control Plane',
    description:
      'VaultCDN beta control plane for cache and edge policy. Live Anycast push stays manual until the connector is online. Not a published global PoP fleet.',
    keywords: ['VaultCDN', 'CDN control plane', 'India CDN policy', 'beta CDN hosting', 'edge cache policy'],
    eyebrow: 'VaultCDN',
    headline: 'CDN policy you can buy — live Anycast push is still gated',
    intro:
      'CDN Starter and Pro create edge policy rows. Checkout asks you to confirm beta scope. This is not a measured worldwide scrubbing or Anycast network.',
    maturity: 'beta',
    honesty: 'A global PoP count, latency, and uptime percentage are not published. City names are not shown as a live fleet.',
    features: [
      { title: 'Policy inventory', body: 'Portal and admin list CDN policies for the account.' },
      { title: 'Beta checkout', body: 'Paid SKUs require an explicit beta acknowledgement.' },
    ],
    steps: [
      { name: 'Read the beta scope', text: 'Confirm live push is manual until the adapter is real.' },
      { name: 'Buy CDN Starter or Pro', text: 'Checkout records the entitlement after payment claim.' },
    ],
    faqs: [
      {
        question: 'Do you operate a global CDN today?',
        answer: 'No live global CDN fleet is claimed. You buy a control-plane SKU with honest beta limits.',
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=cdn-starter', label: 'Checkout CDN Starter' },
    secondaryCta: { href: '/vaulthost/edge/', label: 'Edge honesty page' },
    related: ['/vaulthost/waf', '/vaulthost/dns', '/vaulthost/edge'],
    planId: 'cdn-starter',
    catalogPage: true,
  }),
  landing({
    slug: 'waf',
    path: '/vaulthost/waf',
    group: 'network',
    title: 'VaultWAF Policy Plane',
    description:
      'VaultWAF beta policy plane with OWASP-core metadata and detect/block mode. Not a global scrubbing network until the edge adapter is online.',
    keywords: ['VaultWAF', 'WAF policy India', 'OWASP WAF rules', 'beta WAF hosting'],
    eyebrow: 'VaultWAF',
    headline: 'WAF rules as a control plane, not a claimed scrubbing cloud',
    intro:
      'Create WAF policy metadata, choose detect or block, and keep the inventory in the portal. Live edge enforcement waits on the adapter.',
    maturity: 'beta',
    honesty: 'This is not a planetary WAF PoP console. Security marketing stays aligned, not certified.',
    features: [
      { title: 'Ruleset metadata', body: 'OWASP-core oriented policy records live on the account.' },
      { title: 'Detect or block', body: 'Mode is stored with the policy. Enforcement follows connector status.' },
    ],
    steps: [
      { name: 'Acknowledge beta', text: 'Checkout requires beta confirmation for WAF SKUs.' },
      { name: 'Create a policy', text: 'Use Portal → VaultWAF after the entitlement is active.' },
    ],
    faqs: [
      {
        question: 'Is this a live global WAF?',
        answer: 'No. It is a policy plane until the edge adapter is online.',
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=waf-starter', label: 'Checkout WAF Starter' },
    secondaryCta: { href: '/vaulthost/security/', label: 'Security overview' },
    related: ['/vaulthost/cdn', '/vaulthost/security', '/vaulthost/zero-trust'],
    planId: 'waf-starter',
    catalogPage: true,
  }),
  landing({
    slug: 'onion',
    path: '/vaulthost/onion',
    group: 'network',
    title: 'Onion Hosting Requests',
    description:
      'VaultHost onion hosting request desk. Staff fulfill privacy ingress. This is not a Tor relay operation.',
    keywords: ['onion hosting', 'Tor hidden service hosting request', 'privacy ingress VaultHost'],
    eyebrow: 'Onion hosting',
    headline: 'Request onion ingress — staff fulfill, no relay ops',
    intro:
      'Customers file onion hosting requests from the portal. Operations tracks inventory. ELSxGlobal does not market a Tor relay network.',
    maturity: 'beta',
    honesty: 'Beta privacy ingress. No claim of running Tor relays or exit capacity.',
    features: [
      { title: 'Request queue', body: 'Portal captures the request against the signed-in account.' },
      { title: 'Staff fulfillment', body: 'Admin onion desk tracks status. Credentials follow the same delivery SOP as other services.' },
    ],
    steps: [
      { name: 'Sign in', text: 'Open Portal → Onion hosting.' },
      { name: 'Submit the request', text: 'Staff review and fulfill. Status stays visible on the account.' },
    ],
    faqs: [
      {
        question: 'Do you run Tor relays?',
        answer: 'No. Onion hosting is a request and fulfillment desk.',
      },
    ],
    primaryCta: { href: '/portal/signup/?redirect=/portal/cloud/onion/', label: 'Request onion hosting' },
    related: ['/vaulthost/security', '/vaulthost/tunnel'],
    catalogPage: true,
  }),
  landing({
    slug: 'reseller',
    path: '/vaulthost/reseller',
    group: 'channel',
    title: 'Reseller Office and Storefront',
    description:
      'VaultHost reseller office with customers, wholesale catalog, public /r/ storefront, ledger, and partner API. Apply, get authorized, then sell under your brand kit.',
    keywords: [
      'hosting reseller India',
      'VPS reseller program',
      'white label hosting storefront',
      'reseller ledger GST',
      'VaultHost reseller office',
    ],
    eyebrow: 'Reseller',
    headline: 'A front office for partners — storefront, ledger, and API',
    intro:
      'Authorized resellers use /reseller for customers, orders, catalog, brand, and payouts. Each partner can publish a public storefront. Wholesale margin stays private.',
    maturity: 'ga',
    features: [
      { title: 'Public storefront', body: 'Customers browse list prices at /r/[slug] and check out on VaultHost so GST invoices stay intact.' },
      { title: 'Dual-track ledger', body: 'Commission payable and credit used stay as separate numbers.' },
      { title: 'Partner API', body: 'Integrators still use /api/v1/reseller with scoped keys. The office is the human front system.' },
    ],
    steps: [
      { name: 'Apply', text: 'Submit a partner application from Partner programs.' },
      { name: 'Authorize', text: 'Staff authorize the reseller and the office unlocks.' },
      { name: 'Publish the storefront', text: 'Set the slug and brand kit, then share /r/[slug].' },
    ],
    faqs: [
      {
        question: 'Is the reseller panel API-only?',
        answer: 'No. The office at /reseller is the front system. The partner API remains available for automation.',
      },
    ],
    primaryCta: { href: '/partners/', label: 'Apply as a partner' },
    secondaryCta: { href: '/reseller/', label: 'Open reseller office' },
    related: ['/vaulthost/deal-room', '/vaulthost/partner-api', '/sops'],
    catalogPage: true,
  }),
  landing({
    slug: 'backup',
    path: '/vaulthost/backup',
    group: 'platform',
    title: 'Daily Backup Retainer',
    description:
      'Customer-visible daily backup retainer. Separate from platform pg_dump. Fulfilled manually until the backup adapter is live.',
    keywords: ['daily backup retainer', 'VPS backup India', 'managed backup hosting'],
    eyebrow: 'Backup',
    headline: 'A paid backup retainer — platform dumps stay internal',
    intro:
      'Daily Backup Retainer is a customer SKU. Nightly platform pg_dump is an operations job, not this product.',
    maturity: 'ga',
    honesty: 'Fulfillment is manual until the backup adapter is live. Do not treat this as automated multi-region restore.',
    features: [
      { title: 'Customer SKU', body: 'Listed on pricing and Modules as Daily Backup Retainer.' },
      { title: 'Manual fulfillment', body: 'Staff deliver the agreed backup scope until automation lands.' },
    ],
    steps: [
      { name: 'Buy the retainer', text: 'Checkout backup-daily from pricing.' },
      { name: 'Confirm scope', text: 'Support records what is backed up for that service.' },
    ],
    faqs: [
      {
        question: 'Is this the same as platform disaster recovery?',
        answer: 'No. Platform pg_dump is internal. This retainer is the customer-visible SKU.',
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=backup-daily', label: 'Checkout backup retainer' },
    secondaryCta: { href: '/vaulthost/pricing/?category=backup', label: 'See backup pricing' },
    related: ['/vaulthost/vps', '/vaulthost/retainers'],
    planId: 'backup-daily',
    catalogPage: true,
  }),
  landing({
    slug: 'retainers',
    path: '/vaulthost/retainers',
    group: 'platform',
    title: 'Engineering Retainer Hours',
    description:
      'VaultHost retainer hours for engineering work on your account. Burn is tracked on the portal ledger after purchase.',
    keywords: ['engineering retainer India', 'managed hosting retainer', 'VaultHost retainer hours'],
    eyebrow: 'Retainers',
    headline: 'Buy engineering hours and burn them on the account ledger',
    intro:
      'Retainer hours sit next to hosting. Portal → Retainer hours shows remaining time. Admin records burns against the ledger.',
    maturity: 'ga',
    features: [
      { title: 'Hour ledger', body: 'Customers see remaining hours. Staff record work against the retainer.' },
      { title: 'Separate from compute', body: 'A retainer does not silently provision a VPS.' },
    ],
    steps: [
      { name: 'Purchase hours', text: 'Use pricing or sales to place the retainer SKU.' },
      { name: 'Request work', text: 'Open a ticket or deal room with the task. Hours burn when staff record them.' },
    ],
    faqs: [
      {
        question: 'Are unused hours a cash refund?',
        answer: 'VaultHost orders are non-refundable once placed. Ask sales before purchase if you need a custom scope.',
      },
    ],
    primaryCta: { href: '/portal/signup/?redirect=/portal/retainers/', label: 'View retainer hours' },
    secondaryCta: { href: '/contact/', label: 'Talk to sales' },
    related: ['/vaulthost/backup', '/services', '/vaulthost/deal-room'],
    catalogPage: true,
  }),
  landing({
    slug: 'services-hub',
    path: '/vaulthost/services',
    group: 'platform',
    title: 'All VaultHost Services',
    description:
      'Complete VaultHost catalog: compute, data, network, AI, deal rooms, reseller, backups, downloads, SOPs, and manuals. Each service has its own landing page.',
    keywords: [
      'VaultHost services',
      'all cloud products India',
      'VPS DNS storage AI gateway',
      'deal room hosting reseller',
    ],
    eyebrow: 'Catalog',
    headline: 'Every VaultHost service, with its own landing page',
    intro:
      'Use this hub to reach compute, data, network, AI, channel, and knowledge surfaces. Portal and admin stay private. Public pages stay honest about beta and manual fulfillment.',
    maturity: 'ga',
    features: [
      { title: 'One URL per service', body: 'Search and AI crawlers get a dedicated page, title, FAQ, and structured data.' },
      { title: 'Knowledge attached', body: 'SOPs, manuals, KB, OpenAPI, and download packs sit next to the catalog.' },
    ],
    steps: [
      { name: 'Pick a service', text: 'Open the landing page for the product you need.' },
      { name: 'Buy or apply', text: 'Checkout paid SKUs, or apply for reseller and partner programs.' },
    ],
    faqs: [
      {
        question: 'Where do SDKs and module kits live?',
        answer: 'Download them from /vaulthost/downloads. The TypeScript SDK is not published on npm.',
      },
    ],
    primaryCta: { href: '/vaulthost/pricing/', label: 'See pricing' },
    secondaryCta: { href: '/vaulthost/downloads/', label: 'Downloads' },
    related: ['/services', '/sops', '/manuals', '/docs'],
    catalogPage: true,
  }),
]

/** Existing product URLs that keep custom UI but receive catalog SEO metadata. */
export const EXISTING_SERVICE_SEO: readonly ServiceLanding[] = [
  seoExisting('/vaulthost', 'VaultHost Cloud Platform', 'Premium India-first hosting and cloud control plane with INR+GST billing.', 'platform'),
  seoExisting(
    '/vaulthost/vps',
    'VPS Hosting India — KVM VPS with INR billing',
    'KVM VPS on VaultHost with root access, NVMe storage, portal credentials after fulfillment, and INR+GST checkout.',
    'compute',
    { keywords: ['VPS hosting India', 'KVM VPS India', 'NVMe VPS', 'managed VPS INR', 'Linux VPS hosting'] }
  ),
  seoExisting(
    '/vaulthost/shared',
    'Shared Hosting India — managed plans in INR',
    'Shared hosting plans with INR+GST checkout, SSL, and portal management. Prices come from the plan registry.',
    'compute',
    { keywords: ['shared hosting India', 'cPanel hosting India', 'NVMe hosting plans', 'managed shared hosting'] }
  ),
  seoExisting(
    '/vaulthost/cloud',
    'Cloud Hosting India — VaultHost compute plans',
    'Cloud hosting plans on the VaultHost control plane with INR billing, PAYG or term cycles, and local engineering support.',
    'compute',
    { keywords: ['cloud hosting India', 'scalable cloud hosting', 'VaultHost cloud', 'INR cloud server'] }
  ),
  seoExisting(
    '/vaulthost/dedicated',
    'Dedicated Servers — single-tenant VaultHost metal',
    'Dedicated server plans with local engineering support, INR billing, and credential delivery after fulfillment.',
    'compute',
    { keywords: ['dedicated servers India', 'bare metal hosting', 'VaultHost dedicated'] }
  ),
  seoExisting(
    '/vaulthost/wordpress',
    'Managed WordPress Hosting — INR billing',
    'Managed WordPress hosting on VaultHost with staging, backups, and INR+GST checkout.',
    'compute',
    { keywords: ['managed WordPress hosting India', 'WooCommerce hosting India', 'WordPress hosting INR'] }
  ),
  seoExisting(
    '/vaulthost/workers',
    'Edge Workers — paid VaultHost namespaces',
    'Paid worker namespaces on the cloud console. Not a free global edge and not a published Anycast fleet.',
    'compute',
    { keywords: ['VaultWorkers', 'serverless functions India', 'paid edge workers'] }
  ),
  seoExisting('/vaulthost/serverless', 'Serverless Functions', 'Serverless function hosting on VaultHost.', 'compute'),
  seoExisting('/vaulthost/containers', 'Containers', 'Container workloads managed from the portal.', 'compute'),
  seoExisting('/vaulthost/pages', 'VaultPages', 'Static and Jamstack sites on VaultHost.', 'compute'),
  seoExisting(
    '/vaulthost/dns',
    'VaultDNS — authoritative DNS zones',
    'Manage authoritative DNS zones and records on VaultHost with API controls and Action Gateway safety tiers.',
    'network',
    { keywords: ['VaultDNS', 'authoritative DNS India', 'managed DNS zones'] }
  ),
  seoExisting(
    '/vaulthost/storage',
    'Object Storage — S3-compatible namespaces',
    'S3-compatible object storage namespaces with INR pricing and portal or API management.',
    'data',
    { keywords: ['S3 compatible storage India', 'VaultHost object storage', 'INR object storage'] }
  ),
  seoExisting('/vaulthost/kv', 'VaultKV', 'Key-value namespaces for application config and session data.', 'data'),
  seoExisting('/vaulthost/database', 'Edge SQL', 'Managed SQL surfaces on VaultHost.', 'data'),
  seoExisting('/vaulthost/managed-databases', 'Managed Databases', 'Managed Postgres, MySQL, and Redis-style database instances.', 'data'),
  seoExisting('/vaulthost/managed-supabase', 'VaultBase', 'Managed Postgres and auth via VaultBase.', 'data'),
  seoExisting('/vaulthost/vectorize', 'Vector Database', 'Embedding and vector storage for AI applications.', 'ai'),
  seoExisting('/vaulthost/queues', 'VaultQueues', 'Message queue namespaces on the cloud console.', 'data'),
  seoExisting(
    '/vaulthost/tunnel',
    'VaultTunnel — private ingress tunnels',
    'Create and manage VaultTunnel ingress endpoints without opening public ports. Action Gateway controls apply.',
    'network',
    { keywords: ['VaultTunnel', 'private ingress tunnel', 'secure tunnel hosting India'] }
  ),
  seoExisting('/vaulthost/ssl', 'SSL Certificates', 'TLS certificates with INR checkout.', 'network'),
  seoExisting('/vaulthost/domains', 'Domain Names', 'Domain registration and transfer on VaultHost.', 'network'),
  seoExisting('/vaulthost/ddos', 'DDoS Protection', 'DDoS posture for VaultHost services. No invented scrubbing capacity.', 'network'),
  seoExisting('/vaulthost/load-balancer', 'Load Balancer', 'Traffic distribution in front of VaultHost workloads.', 'network'),
  seoExisting('/vaulthost/bot-management', 'Bot Management', 'Bot controls on the security plane.', 'network'),
  seoExisting('/vaulthost/zero-trust', 'Zero Trust Access', 'Zero-trust access patterns for VaultHost customers.', 'network'),
  seoExisting('/vaulthost/security', 'Security', 'VaultHost security overview, WAF policy plane, and compliance wording.', 'network'),
  seoExisting('/vaulthost/edge', 'VaultEdge', 'Honest edge page: unpublished PoP count, beta CDN SKUs.', 'network'),
  seoExisting(
    '/vaulthost/ai-gateway',
    'VaultAI Gateway — multi-model API proxy',
    'LiteLLM proxy for configured models with usage controls. Paid entitlement required. Not an unlimited free model marketplace.',
    'ai',
    { keywords: ['VaultAI Gateway', 'LiteLLM proxy India', 'multi-model AI API'] }
  ),
  seoExisting('/vaulthost/inference', 'AI Inference', 'Inference endpoints behind the AI gateway.', 'ai'),
  seoExisting('/vaulthost/ai-pipelines', 'AI Pipelines', 'Pipeline surfaces for AI workflows.', 'ai'),
  seoExisting('/vaulthost/ai-ops', 'AI Ops', 'AI operations on the VaultHost control plane.', 'ai'),
  seoExisting('/vaulthost/vaultanalytics', 'VaultAnalytics', 'First-party product analytics. Not Mixpanel.', 'platform'),
  seoExisting('/vaulthost/analytics', 'Analytics', 'Analytics product overview.', 'platform'),
  seoExisting('/vaulthost/vaultgit', 'VaultGit', 'Self-hosted Git with Gitea.', 'platform'),
  seoExisting('/vaulthost/vaultautomation', 'VaultAutomation', 'n8n workflow automation.', 'platform'),
  seoExisting('/vaulthost/vaultchat', 'VaultChat', 'Team chat with Mattermost.', 'platform'),
  seoExisting('/vaulthost/stream', 'Stream', 'Video upload and playback.', 'platform'),
  seoExisting('/vaulthost/images', 'Images', 'Image optimization.', 'platform'),
  seoExisting('/vaulthost/email', 'Email Hosting', 'Email hosting options on VaultHost.', 'platform'),
  seoExisting('/vaulthost/email-routing', 'Email Routing', 'Domain email forwarding.', 'platform'),
  seoExisting('/vaulthost/monitoring', 'Monitoring', 'Metrics, logs, and traces.', 'platform'),
  seoExisting('/vaulthost/ci-cd', 'CI/CD', 'Build and deploy pipelines.', 'platform'),
  seoExisting('/vaulthost/website-builder', 'Website Builder', 'Website builder add-on.', 'platform'),
  seoExisting('/vaulthost/downloads', 'Downloads', 'TypeScript SDK, OpenAPI, app packs, and module kits.', 'knowledge'),
  seoExisting('/vaulthost/partner-api', 'Partner API', 'Reseller and partner HTTP API reference.', 'channel'),
  seoExisting('/vaulthost/pricing', 'Pricing', 'INR+GST VaultHost plans from the plan registry.', 'platform'),
  seoExisting('/vaulthost/kb', 'Knowledge Base', 'Customer guides for VaultHost.', 'knowledge'),
  seoExisting(
    '/vaulthost/migration',
    'Hosting Migration onto VaultHost',
    'Assisted migration of sites, databases, DNS, and mail onto VaultHost. Scope and any included transfer are confirmed on the plan and by sales — no invented migration counts.',
    'platform',
    { keywords: ['website migration India', 'migrate to VaultHost', 'cPanel migration', 'WordPress migration India'] }
  ),
  seoExisting('/vaulthost/compare', 'Compare Plans', 'Side-by-side VaultHost plan comparison.', 'platform'),
  seoExisting('/vaulthost/addons', 'Add-ons', 'Optional VaultHost products.', 'platform'),
  seoExisting(
    '/vaulthost/data-centers',
    'Data Centers — India-first location posture',
    'Published VaultHost location posture with INR billing. PoP counts and city fleets are not invented for SEO.',
    'platform',
    { keywords: ['data centers India', 'India hosting region', 'VaultHost location'] }
  ),
  seoExisting(
    '/vaulthost/status',
    'Platform Status',
    'Live VaultHost health from deployment probes — app, auth, database, and API checks.',
    'platform'
  ),
]

/** ELSxGlobal enterprise service landings that keep custom UI. */
export const ENTERPRISE_SERVICE_SEO: readonly ServiceLanding[] = [
  seoExisting(
    '/services/custom-software/mobile-apps',
    'Mobile App Development — iOS and Android',
    'Native and cross-platform mobile apps for consumer products and internal enterprise tools.',
    'enterprise',
    {
      keywords: ['mobile app development India', 'iOS Android enterprise apps', 'ELSxGlobal mobile'],
      related: ['/services', '/software', '/manuals'],
    }
  ),
  seoExisting(
    '/services/custom-software/saas-architecture',
    'SaaS Architecture — multi-tenant platforms',
    'Architecture and engineering for multi-tenant SaaS, billing systems, and cloud-native infrastructure.',
    'enterprise',
    {
      keywords: ['SaaS architecture India', 'multi-tenant platform development', 'SaaS billing systems'],
      related: ['/services', '/software', '/manuals'],
    }
  ),
  seoExisting(
    '/services/ai-ml/predictive-analytics',
    'Predictive Analytics — forecasting and risk models',
    'Machine learning models that forecast trends, identify risk, and turn operational data into decisions.',
    'enterprise',
    {
      keywords: ['predictive analytics India', 'ML forecasting', 'risk models ELSxKPO'],
      related: ['/services', '/ai-solutions', '/manuals'],
    }
  ),
  seoExisting(
    '/services/ai-ml/generative-ai',
    'Generative AI and LLM systems',
    'RAG pipelines, custom agents, and LLM applications on proprietary data. Unpublished research is not sold as a shipped model.',
    'enterprise',
    {
      keywords: ['generative AI development India', 'RAG pipeline', 'custom LLM agents', 'enterprise LLM'],
      related: ['/services', '/ai-solutions', '/docs/ai-agent'],
    }
  ),
  seoExisting(
    '/services/ai-ml/computer-vision',
    'Computer Vision — image and video models',
    'Computer vision models that extract information from images and video for inspection, automation, and decision support.',
    'enterprise',
    {
      keywords: ['computer vision development India', 'image recognition models', 'video analytics'],
      related: ['/services', '/ai-solutions', '/manuals'],
    }
  ),
  seoExisting(
    '/services/cloud-devops/kubernetes',
    'Kubernetes engineering and operations',
    'Design, deploy, and operate Kubernetes for microservices. Not a claim of a global managed K8s PoP fleet.',
    'enterprise',
    {
      keywords: ['Kubernetes consulting India', 'managed Kubernetes engineering', 'microservices DevOps'],
      related: ['/services', '/cloud', '/vaulthost/containers'],
    }
  ),
  seoExisting(
    '/services/cloud-devops/migration',
    'Cloud Migration — applications and data',
    'Migrate infrastructure, applications, and data to cloud platforms with a documented cutover plan.',
    'enterprise',
    {
      keywords: ['cloud migration India', 'legacy to cloud', 'application migration'],
      related: ['/services', '/cloud', '/vaulthost/migration'],
    }
  ),
  seoExisting(
    '/services/cloud-devops/cybersecurity',
    'Cybersecurity and penetration testing',
    'Vulnerability assessment, penetration testing, and security engineering. A staffed 24/7 SOC is not claimed unless contracted.',
    'enterprise',
    {
      keywords: ['penetration testing India', 'vulnerability assessment', 'cybersecurity consulting'],
      related: ['/services', '/vaulthost/security', '/sops'],
    }
  ),
  seoExisting(
    '/services/erp-crm/sap-integration',
    'SAP and Odoo integration',
    'Integrations connecting SAP, Odoo, and legacy ERP systems to SaaS apps, custom frontends, and data platforms.',
    'enterprise',
    {
      keywords: ['SAP integration India', 'Odoo integration', 'ERP S/4HANA integration'],
      related: ['/services', '/erp-crm', '/manuals'],
    }
  ),
  seoExisting(
    '/services/erp-crm/salesforce',
    'Salesforce customization and integration',
    'Customize, integrate, and extend Salesforce so the CRM matches the sales process.',
    'enterprise',
    {
      keywords: ['Salesforce customization India', 'Salesforce integration', 'CRM implementation'],
      related: ['/services', '/erp-crm', '/manuals'],
    }
  ),
  seoExisting(
    '/services/digital-transformation/consulting',
    'Digital transformation consulting',
    'Technology advisory that aligns architecture, spend, and operating model with business goals.',
    'enterprise',
    {
      keywords: ['digital transformation consulting India', 'IT architecture advisory', 'ELSxConsultancy'],
      related: ['/services', '/elsxconsultancy', '/manuals'],
    }
  ),
  seoExisting(
    '/services/digital-transformation/legacy-modernization',
    'Legacy modernization',
    'Upgrade aging software to maintainable architectures without stopping the business.',
    'enterprise',
    {
      keywords: ['legacy modernization India', 'monolith refactoring', 'application modernization'],
      related: ['/services', '/software', '/manuals'],
    }
  ),
]

export const DOCS_SEO: readonly ServiceLanding[] = [
  seoExisting(
    '/docs/api',
    'API Manual — VaultHost OpenAPI',
    'Public API manual for VaultHost and partner endpoints. Secrets and live customer data are not documented here.',
    'knowledge',
    { keywords: ['VaultHost API', 'OpenAPI manual', 'hosting API India'], related: ['/docs', '/manuals', '/vaulthost/downloads'] }
  ),
  seoExisting(
    '/docs/developer',
    'Developer Manual — SDK, MCP, and ADRs',
    'Developer notes for the TypeScript SDK pack, MCP client, and architecture decisions. Go, Python, and Terraform providers are not shipped.',
    'knowledge',
    { keywords: ['VaultHost SDK', 'developer manual', 'MCP client'], related: ['/docs', '/vaulthost/downloads', '/manuals'] }
  ),
  seoExisting(
    '/docs/partner',
    'Partner Manual — reseller and agency desks',
    'Partner operating notes for reseller office, storefront, and API keys.',
    'knowledge',
    { keywords: ['VaultHost partner manual', 'reseller documentation'], related: ['/docs', '/vaulthost/reseller', '/sops'] }
  ),
  seoExisting(
    '/docs/customer',
    'Customer Manual — portal and billing',
    'Customer guide for portal sign-in, services, invoices, and support.',
    'knowledge',
    { keywords: ['VaultHost customer manual', 'portal guide'], related: ['/docs', '/vaulthost/kb', '/sops'] }
  ),
  seoExisting(
    '/docs/ai-agent',
    'AI Agent Manual — Action Gateway',
    'How the ELSxGlobal agent uses tools and Action Gateway tiers. Destructive work stays dual-control.',
    'knowledge',
    { keywords: ['ELSxGlobal AI agent', 'Action Gateway manual'], related: ['/docs', '/sops', '/manuals'] }
  ),
  seoExisting(
    '/docs/admin',
    'Admin Manual — staff desks',
    'Staff operating notes. This URL is not indexed.',
    'knowledge',
    { keywords: ['VaultHost admin manual'], related: ['/docs'], noIndex: true }
  ),
]

function seoExisting(
  path: string,
  title: string,
  description: string,
  group: ServiceLanding['group'],
  extra?: { keywords?: string[]; noIndex?: boolean; related?: string[] }
): ServiceLanding {
  const slug = path.replace(/^\//, '').replace(/\//g, '-') || 'home'
  return {
    slug,
    path,
    group,
    title,
    description,
    keywords: extra?.keywords ?? [title, 'VaultHost', 'ELSxGlobal', 'INR GST hosting', slug.replace(/-/g, ' ')],
    eyebrow: title,
    headline: title,
    intro: description,
    maturity: 'ga',
    features: [],
    steps: [],
    faqs: [
      {
        question: `How do I start with ${title}?`,
        answer: `Open ${path}, review the plan, then sign in to checkout or the portal. ${CONTACT_LINE}`,
      },
    ],
    primaryCta: { href: path, label: `Open ${title}` },
    related: extra?.related ?? ['/vaulthost/services', '/vaulthost/pricing', '/vaulthost/kb'],
    noIndex: extra?.noIndex,
  }
}

export const KNOWLEDGE_HUBS: readonly ServiceLanding[] = [
  landing({
    slug: 'sops',
    path: '/sops',
    group: 'knowledge',
    title: 'Operating Procedures and SOPs',
    description:
      'Public index of ELSxGlobal and VaultHost operating procedures: fulfillment, reseller, deal-adjacent delivery, connectors, and customer access.',
    keywords: ['VaultHost SOP', 'hosting runbooks', 'reseller operating procedures', 'ELSxGlobal manuals'],
    eyebrow: 'SOPs',
    headline: 'Operating procedures customers and partners can read',
    intro:
      'These summaries come from the platform SOP registry. Staff still execute dual-control actions in admin. Secrets and credentials never appear here.',
    maturity: 'ga',
    features: [
      { title: 'Registry sourced', body: 'Titles and summaries match lib/modules/sops. Admin can sync them into the SOP desk.' },
      { title: 'Human gates marked', body: 'Fulfillment and credential delivery stay operator steps when auto-provisioning is off.' },
    ],
    steps: [
      { name: 'Read the SOP', text: 'Open the matching guide before you buy or apply.' },
      { name: 'Use the portal', text: 'Customers execute their side from portal desks. Staff execute admin desks.' },
    ],
    faqs: [
      {
        question: 'Are SOPs a substitute for the portal?',
        answer: 'No. SOPs explain the procedure. The portal and admin desks perform the work.',
      },
    ],
    primaryCta: { href: '/manuals/', label: 'Open manuals' },
    secondaryCta: { href: '/vaulthost/kb/', label: 'Knowledge base' },
    related: ['/manuals', '/docs', '/vaulthost/services'],
    catalogPage: true,
  }),
  landing({
    slug: 'manuals',
    path: '/manuals',
    group: 'knowledge',
    title: 'Manuals, R&D Notes, and Product Guides',
    description:
      'ELSxGlobal manuals for VaultHost products, APIs, SDKs, reseller office, deal rooms, and division services. R&D notes stay tied to published docs, not invented research claims.',
    keywords: ['VaultHost manuals', 'ELSxGlobal R&D', 'SDK install guide', 'OpenAPI manual', 'deal room manual'],
    eyebrow: 'Manuals',
    headline: 'Manuals for every product, API, and operating desk',
    intro:
      'Start here for KB articles, OpenAPI, SDK downloads, SOPs, and division docs. Unpublished research is not marketed as a shipped product.',
    maturity: 'ga',
    features: [
      { title: 'Product manuals', body: 'Each service landing links to checkout, portal, and the matching KB guide.' },
      { title: 'Developer manuals', body: 'OpenAPI, TypeScript SDK pack, and partner API sit on public download and docs routes.' },
    ],
    steps: [
      { name: 'Choose a manual', text: 'Open the KB, docs hub, downloads, or SOP index.' },
      { name: 'Follow the live path', text: 'Use the portal for account work. Use checkout for paid SKUs.' },
    ],
    faqs: [
      {
        question: 'Where is the SDK?',
        answer: 'Download the TypeScript pack from /vaulthost/downloads. It is not on npm. Go, Python, and Terraform providers are not shipped.',
      },
    ],
    primaryCta: { href: '/docs/', label: 'Documentation hub' },
    secondaryCta: { href: '/vaulthost/downloads/', label: 'Download SDK and kits' },
    related: ['/sops', '/vaulthost/kb', '/docs/api', '/vaulthost/services'],
    catalogPage: true,
  }),
]

const BY_PATH = new Map<string, ServiceLanding>()
for (const item of [
  ...SERVICE_LANDINGS,
  ...EXISTING_SERVICE_SEO,
  ...KNOWLEDGE_HUBS,
  ...ENTERPRISE_SERVICE_SEO,
  ...DOCS_SEO,
]) {
  BY_PATH.set(item.path, item)
}

export function getServiceLanding(path: string): ServiceLanding | undefined {
  const normalized = path.replace(/\/+$/, '') || '/'
  return BY_PATH.get(normalized)
}

export function listCatalogPages(): ServiceLanding[] {
  return [...SERVICE_LANDINGS, ...KNOWLEDGE_HUBS].filter((s) => s.catalogPage)
}

export function listAllPublicServices(): ServiceLanding[] {
  return [...EXISTING_SERVICE_SEO, ...SERVICE_LANDINGS.filter((s) => s.slug !== 'services-hub'), ...KNOWLEDGE_HUBS]
}

export function listEnterpriseLandings(): ServiceLanding[] {
  return [...ENTERPRISE_SERVICE_SEO]
}

export function listDocsLandings(): ServiceLanding[] {
  return DOCS_SEO.filter((s) => !s.noIndex)
}

export function listServiceSeoRoutes(): Array<{ path: string; changeFrequency: 'weekly'; priority: number }> {
  const paths = new Set<string>()
  const routes: Array<{ path: string; changeFrequency: 'weekly'; priority: number }> = []
  const items = [
    ...listAllPublicServices(),
    ...SERVICE_LANDINGS.filter((s) => s.slug === 'services-hub'),
    ...listEnterpriseLandings(),
    ...listDocsLandings(),
  ]
  for (const item of items) {
    if (item.noIndex || paths.has(item.path)) continue
    paths.add(item.path)
    routes.push({
      path: item.path,
      changeFrequency: 'weekly',
      priority:
        item.path === '/vaulthost/services' || item.path === '/vaulthost/deal-room' || item.path === '/services'
          ? 0.85
          : 0.7,
    })
  }
  return routes
}
