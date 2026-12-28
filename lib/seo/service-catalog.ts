/**
 * Public service landing SSOT for VaultHost + ELSxGlobal crawlable offers.
 * New pages render from this catalog. Existing product pages still own their UI;
 * layouts pull titles, descriptions, FAQs, and JSON-LD from here.
 */

import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation'
import { listMarketingLandings } from '@/lib/seo/marketing-landings'
import { getProductLanding, listProductLandings } from '@/lib/seo/product-landings'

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
  'Talk to sales from the contact page if you want the plan scoped for your team.'

function landing(partial: ServiceLanding): ServiceLanding {
  return partial
}

export const SERVICE_LANDINGS: readonly ServiceLanding[] = [
  landing({
    slug: 'deal-room',
    path: '/vaulthost/deal-room',
    group: 'channel',
    title: 'Deal rooms — signed-in notes, invites, and account files',
    description:
      'VaultHost deal rooms are a signed-in desk for titled notes, email invites, and recorded NDA acceptance. VaultVDR bind needs a configured adapter. The default stack does not publish watermarks or a virtual data room fleet. Account files sit on storage with a 10 MB portal upload cap.',
    keywords: [
      'VaultHost deal room',
      'signed-in deal room',
      'vdr-coneshare-starter',
      'VaultVDR starter',
      'deal room notes India',
      'INR deal room',
    ],
    eyebrow: 'Deal rooms',
    headline: 'Signed-in rooms for notes and invites. No VDR fleet is published.',
    intro:
      'Sign in, open a room, invite people by email, and store titled notes. Files for the deal sit on account storage. Catalog watermark bullets are registry copy. Bind waits for a configured adapter.',
    maturity: 'beta',
    honesty:
      'Opening a room does not require the marketplace SKU. Buying vdr-coneshare-starter writes a paid service row and does not configure watermarks. Room documents are notes. Portal storage uploads stop at 10 MB.',
    features: [
      { title: 'Signed-in rooms', body: '/portal/deal-room lists rooms this account owns or was invited to. Pending invites hide notes until accept.' },
      { title: 'Notes, not a file vault', body: 'The room desk stores titled notes. Actual files go on /portal/cloud/storage. Portal uploads stop at 10 MB.' },
      { title: 'Adapter-gated VaultVDR bind', body: 'The owner can request a bind. The default stack does not ship the adapter. Watermarks are not live by default.' },
    ],
    steps: [
      { name: 'Sign in', text: 'Open /portal/deal-room after you have an account.' },
      { name: 'Create a room', text: 'Name the room and invite emails. Invitees sign in with that email to accept.' },
      { name: 'Store files on storage', text: 'Buy a storage plan if you need account files. Portal uploads stop at 10 MB.' },
    ],
    faqs: [
      {
        question: 'Can anyone download files from this page?',
        answer: 'No. This page introduces the product. Room notes stay behind sign-in. Account files stay on the storage desk as authenticated downloads.',
      },
      {
        question: 'What compliance wording do you use?',
        answer: 'VaultHost uses ISO 27001-aligned controls. Payments use PCI-DSS compliant payment processing via Razorpay.',
      },
    ],
    primaryCta: { href: '/portal/deal-room/', label: 'Open deal rooms' },
    secondaryCta: { href: '/contact/', label: 'Talk to sales' },
    related: ['/vaulthost/storage', '/vaulthost/reseller', '/vaulthost/retainers'],
    planId: 'vdr-coneshare-starter',
  }),
  landing({
    slug: 'cdn',
    path: '/vaulthost/cdn',
    group: 'network',
    title: 'VaultCDN — origin, domain, and cache TTL inventory',
    description:
      'VaultCDN sells cdn-starter and cdn-pro policy inventory on a signed-in account. Origin, domain, and cache TTL are stored. A live global CDN, cache hit rates, and a PoP map are not published.',
    keywords: ['VaultCDN', 'CDN policy India', 'cache policy console', 'VaultHost CDN', 'cdn-starter'],
    eyebrow: 'VaultCDN',
    headline: 'Cache policy inventory for your VaultHost account',
    intro:
      'Buy cdn-starter or cdn-pro, sign in, and store origin, domain, and cache TTL on /portal/cloud/cdn. Stored TTL is not a live CDN push. Adapter status stays later until the connector is real.',
    maturity: 'beta',
    honesty:
      'The CDN desk is account policy inventory. Coverage, a live CDN adapter, cache hit rates, and a PoP map are not published. Ask sales before you plan a launch around a city.',
    features: [
      { title: 'Origin, domain, and TTL intent', body: 'Record cache policy for the signed-in account. Saving a row does not attach a live CDN.' },
      { title: 'Account inventory', body: 'Every policy stays attached to the signed-in VaultHost account. Cache hit rates and a PoP map stay unpublished.' },
      { title: 'Paid Starter and Pro SKUs', body: `Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. This plan asks you to confirm beta scope. Staff hours are retainers.` },
    ],
    steps: [
      { name: 'Start a CDN plan', text: 'Checkout cdn-starter or cdn-pro. Tax follows the buyer billing country. Confirm beta scope.' },
      { name: 'Store policy', text: 'Save origin, domain, and TTL on /portal/cloud/cdn after sign-in.' },
      { name: 'Read adapter status', text: 'The desk reports when no live CDN adapter is attached.' },
    ],
    faqs: [
      {
        question: 'Does buying VaultCDN put my site on a global edge fleet?',
        answer: 'No. VaultCDN on this site is policy inventory. A live CDN adapter, cache hit rates, and a PoP map are not published.',
      },
      {
        question: 'Which CDN plans can I buy?',
        answer: `The plan registry publishes cdn-starter and cdn-pro. Prices are INR. ${CATALOG_TAX_CARD_NOTE}. There is no free CDN tier.`,
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=cdn-starter', label: 'Start with CDN Starter' },
    secondaryCta: { href: '/portal/cloud/cdn/', label: 'Open the CDN desk' },
    related: ['/vaulthost/waf', '/vaulthost/edge', '/vaulthost/dns', '/vaulthost/ssl'],
    planId: 'cdn-starter',
  }),
  landing({
    slug: 'waf',
    path: '/vaulthost/waf',
    group: 'network',
    title: 'VaultWAF — detect or block policy inventory',
    description:
      'VaultWAF sells waf-starter policy inventory on a signed-in account. Detect or block mode and owasp_core metadata are stored. Live blocking, rule hits, and a managed WAF fleet are not published.',
    keywords: ['VaultWAF', 'WAF policy India', 'firewall policy console', 'VaultHost security', 'waf-starter'],
    eyebrow: 'VaultWAF',
    headline: 'Firewall policy inventory for your VaultHost account',
    intro:
      'Buy waf-starter, sign in, and store detect or block intent on /portal/cloud/waf. Stored rules are not live enforcement. Adapter status stays later until the connector is real.',
    maturity: 'beta',
    honesty:
      'The WAF desk is account policy inventory. Live rule hits and blocked-attack counts are not published. Security wording stays ISO 27001-aligned.',
    features: [
      { title: 'Detect or block intent', body: 'Record whether a rule should watch or stop traffic. Saving a rule does not attach a live WAF.' },
      { title: 'Account inventory', body: 'Every policy stays attached to the signed-in VaultHost account. Hits and blocked counts stay unpublished.' },
      { title: 'Paid waf-starter SKU', body: `Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. The plan registry publishes one WAF plan. Staff hours are retainers.` },
    ],
    steps: [
      { name: 'Start a WAF plan', text: 'Checkout waf-starter. Tax follows the buyer billing country.' },
      { name: 'Write policy', text: 'Create detect or block policy on /portal/cloud/waf after sign-in.' },
      { name: 'Read adapter status', text: 'The desk reports when no live WAF adapter is attached.' },
    ],
    faqs: [
      {
        question: 'Is VaultWAF a global scrubbing network?',
        answer: 'No. VaultWAF on this site is policy inventory. Live enforcement is not published.',
      },
      {
        question: 'Which WAF plan can I buy?',
        answer: `The plan registry publishes waf-starter. Prices are INR. ${CATALOG_TAX_CARD_NOTE}. There is no free WAF tier.`,
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=waf-starter', label: 'Start with WAF Starter' },
    secondaryCta: { href: '/portal/cloud/waf/', label: 'Open the WAF desk' },
    related: ['/vaulthost/cdn', '/vaulthost/security', '/vaulthost/zero-trust', '/vaulthost/ddos'],
    planId: 'waf-starter',
  }),
  landing({
    slug: 'onion',
    path: '/vaulthost/onion',
    group: 'network',
    title: 'Onion hosting — staff-recorded hostname inventory',
    description:
      'Onion hosting sells onion-hosting-starter inventory on a signed-in account. Status starts pending_manual. A hostname appears only after staff record it. Live reachability and a hidden-service fleet are not published.',
    keywords: ['onion hosting', 'privacy ingress India', 'VaultHost onion', 'staff-recorded hostname', 'onion-hosting-starter'],
    eyebrow: 'Onion hosting',
    headline: 'Staff-recorded hostname inventory for your VaultHost account',
    intro:
      'Buy onion-hosting-starter, sign in, and file a request on /portal/cloud/onion. Status starts pending_manual. A .onion hostname appears only after staff record it. Live reachability is not published.',
    maturity: 'beta',
    honesty:
      'The onion desk is account hostname inventory. A live hidden-service network, circuit counts, and an anonymity SLA are not published. This desk does not deliver SSH passwords or private keys.',
    features: [
      { title: 'Staff-recorded hostname', body: 'File a request on the signed-in account. A hostname appears only after staff record it.' },
      { title: 'Owning-session inventory', body: 'The recorded hostname is visible to the owning signed-in session. This desk stores no private keys.' },
      { title: 'Paid onion-hosting-starter SKU', body: `Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. This plan asks you to confirm beta scope. Staff hours are retainers.` },
    ],
    steps: [
      { name: 'Start the privacy plan', text: 'Checkout onion-hosting-starter. Tax follows the buyer billing country. Confirm beta scope.' },
      { name: 'File a request', text: 'Open /portal/cloud/onion after sign-in. Status starts pending_manual.' },
      { name: 'Read the recorded hostname', text: 'The owning session can read a hostname after staff record it. Live reachability stays unpublished.' },
    ],
    faqs: [
      {
        question: 'Is onion hosting a live hidden-service network?',
        answer: 'No. Onion hosting on this site is staff-fulfilled hostname inventory. Live reachability is not published.',
      },
      {
        question: 'Which onion plan can I buy?',
        answer: `The plan registry publishes onion-hosting-starter. Prices are INR. ${CATALOG_TAX_CARD_NOTE}. There is no free onion tier.`,
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=onion-hosting-starter', label: 'Start with Onion Hosting Starter' },
    secondaryCta: { href: '/portal/cloud/onion/', label: 'Open the onion desk' },
    related: ['/vaulthost/security', '/vaulthost/waf', '/vaulthost/zero-trust', '/vaulthost/tunnel'],
    planId: 'onion-hosting-starter',
  }),
  landing({
    slug: 'reseller',
    path: '/vaulthost/reseller',
    group: 'channel',
    title: 'Reseller office — authorized partner inventory',
    description:
      'Reseller Hosting Starter sells reseller-hosting-starter from the plan registry. The office, storefront slug, dual-track ledger, and partner API open after staff authorize an active reseller. Checkout stays on VaultHost at list prices. A public commission table and custom-domain merchant-of-record checkout are not published.',
    keywords: [
      'VaultHost reseller office',
      'reseller-hosting-starter',
      'authorized partner office',
      'reseller ledger GST',
      'VaultHost partner apply',
    ],
    eyebrow: 'Reseller',
    headline: 'Authorized partner office. Staff unlock the desk.',
    intro:
      'Buy reseller-hosting-starter if you need the agency pack. Apply at /partners for an office. Staff authorize an active reseller on a registered portal user. The storefront slug is a branded list-price catalog. Checkout stays on VaultHost. Margin is set on the reseller record, not as a public commission table.',
    maturity: 'ga',
    honesty:
      'Buying the reseller SKU writes a paid service row. It does not mint a reseller office. Custom domain, merchant-of-record checkout, automatic bank payouts, and a public wholesale discount are not published. Registry bullets that mention client-account packs or nameserver work are catalog copy.',
    features: [
      { title: 'Staff-authorized office', body: 'After apply and staff authorization, /portal/reseller lists customers, orders, catalog, ledger, keys, brand, storefront, and webhooks.' },
      { title: 'List-price storefront slug', body: 'An authorized reseller can publish /r/[slug]. Customers see registry list prices and check out on VaultHost.' },
      { title: 'Dual-track ledger', body: 'Commission payable and credit used stay separate. Staff record GST/TDS payouts. Automatic bank transfer is not published.' },
    ],
    steps: [
      { name: 'Apply', text: 'Submit a partner application with jurisdiction tax identity.' },
      { name: 'Get authorized', text: 'Staff review the application and create an active reseller on a portal user.' },
      { name: 'Open the office', text: 'Sign in, link customers, and sell at registry list prices. A storefront slug is optional.' },
    ],
    faqs: [
      {
        question: 'Does buying reseller-hosting-starter unlock the office?',
        answer: 'No. Checkout writes a paid service row. Staff authorize the reseller separately. An unauthorized session does not list a ledger.',
      },
      {
        question: 'Is there a published commission rate?',
        answer: 'No. Margin lives on the authorized reseller record. This landing does not publish a commission table or a wholesale discount.',
      },
    ],
    primaryCta: { href: '/partners/', label: 'Apply as a partner' },
    secondaryCta: { href: '/portal/reseller/', label: 'Open reseller office' },
    related: ['/vaulthost/deal-room', '/vaulthost/partner-api'],
    planId: 'reseller-hosting-starter',
  }),
  landing({
    slug: 'partner-api',
    path: '/vaulthost/partner-api',
    group: 'channel',
    title: 'Partner API — reseller HTTP after staff authorize',
    description:
      'Authorized partners call /api/v1/reseller with hashed keys, Idempotency-Key, spend caps, and plan-registry list prices. Staff authorize an active reseller first. Checkout stays on VaultHost. Buying reseller-hosting-starter does not mint keys.',
    keywords: [
      'VaultHost partner API',
      'reseller API',
      'Idempotency-Key reseller',
      'hashed reseller keys',
      'reseller spend caps',
    ],
    eyebrow: 'Partner API',
    headline: 'Reseller HTTP after staff authorize. Hashed keys, list prices, spend caps.',
    intro:
      `Staff authorize an active reseller first. Authorized partners mint hashed read, provision, or billing keys. GET /api/v1/reseller returns this reseller’s snapshot. POST mutations require Idempotency-Key. order_create needs a linked existing portal user and uses plan-registry list prices. ${CATALOG_TAX_CARD_NOTE}.`,
    maturity: 'ga',
    honesty:
      'Buying reseller-hosting-starter writes a paid service row. It does not mint keys. Custom-domain merchant-of-record checkout, automatic bank payouts, and per-SKU wholesale price overrides are not published.',
    features: [
      { title: 'Hashed keys after staff authorize', body: 'Mint read, provision, or billing keys on /portal/reseller after staff authorize. The secret is shown once. The store keeps a hash and a prefix.' },
      { title: 'Idempotency-Key and spend caps', body: 'POST mutations require Idempotency-Key with 8 to 128 characters. order_create respects max_order_paise and daily_spend_cap_paise on the key.' },
      { title: 'List-price orders', body: `order_create uses plan-registry list prices. ${CATALOG_TAX_CARD_NOTE}. Default payment is customer checkout on VaultHost. use_credit works only when settlement_mode is wholesale_invoice.` },
    ],
    steps: [
      { name: 'Get authorized', text: 'Apply at /partners. Staff authorize an active reseller on a registered portal user.' },
      { name: 'Mint a hashed key', text: 'Open /portal/reseller, mint a read, provision, or billing key, and copy the secret once.' },
      { name: 'Call the shipped HTTP API', text: 'GET the snapshot. POST invite, link_customer, or order_create with Idempotency-Key. Link customers before creating orders.' },
    ],
    faqs: [
      {
        question: 'Does buying reseller-hosting-starter unlock the partner API?',
        answer: 'No. Checkout writes a paid service row. Staff authorize an active reseller before keys can call /api/v1/reseller.',
      },
      {
        question: 'Do POST mutations need Idempotency-Key?',
        answer: 'Yes. invite, link_customer, and order_create require Idempotency-Key. A missing or short key returns 400. The same key with a different body returns 409.',
      },
    ],
    primaryCta: { href: '/partners/', label: 'Apply as a partner' },
    secondaryCta: { href: '/docs/partner/', label: 'Full partner HTTP notes' },
    related: ['/docs/partner', '/vaulthost/reseller', '/partners'],
    planId: 'reseller-hosting-starter',
  }),
  landing({
    slug: 'backup',
    path: '/vaulthost/backup',
    group: 'platform',
    title: 'Daily Backup Retainer — staff-scoped account product',
    description:
      'Daily Backup Retainer sells backup-daily from the plan registry. Support confirms coverage. Restore requests go through portal support. A daily snapshot fleet, retention clock, and one-click restore are not published.',
    keywords: ['daily backup retainer', 'VaultHost backup', 'backup-daily', 'staff-scoped backup', 'INR backup India'],
    eyebrow: 'Backup',
    headline: 'Staff-scoped backup retainer for your VaultHost account',
    intro:
      'Buy backup-daily, sign in, and confirm coverage on /portal/support. Checkout writes a paid service row. Daily offsite snapshots, a retention clock, and one-click restore are not published. The nightly platform database dump is operator ops, not this SKU.',
    maturity: 'ga',
    honesty:
      'The backup SKU is a staff-scoped retainer. There is no signed-in backup desk, no customer restore API, and no published RPO or RTO. Registry bullets that mention snapshots or retention are catalog copy, not live capabilities.',
    features: [
      { title: 'Staff-scoped coverage', body: 'Support records which services are covered. Checkout does not start a daily snapshot job.' },
      { title: 'Restore through support', body: 'Open /portal/support with the service id. There is no portal restore calendar.' },
      { title: 'Paid backup-daily SKU', body: `Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. Staff hours are retainers. Platform database dumps stay operator ops.` },
    ],
    steps: [
      { name: 'Buy backup-daily', text: 'Checkout the registry SKU. Tax follows the buyer billing country.' },
      { name: 'Confirm coverage', text: 'Open /portal/support and name the services in scope.' },
      { name: 'Request restore on a ticket', text: 'Restore is a staff thread. One-click restore is not published.' },
    ],
    faqs: [
      {
        question: 'Does buying Daily Backup Retainer start daily snapshots?',
        answer: 'No. backup-daily is a staff-scoped retainer. A daily snapshot fleet, retention clock, and restore API are not published.',
      },
      {
        question: 'Which backup plan can I buy?',
        answer: `The plan registry publishes backup-daily. Prices are INR. ${CATALOG_TAX_CARD_NOTE}. There is no free backup tier.`,
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=backup-daily', label: 'Start with Daily Backup Retainer' },
    secondaryCta: { href: '/portal/support/', label: 'Open portal support' },
    related: ['/vaulthost/vps', '/vaulthost/addons/backups', '/vaulthost/retainers', '/vaulthost/storage'],
    planId: 'backup-daily',
  }),
  landing({
    slug: 'retainers',
    path: '/vaulthost/retainers',
    group: 'platform',
    title: 'Staff-hour retainers — registry SKUs and portal ledger',
    description:
      `VaultHost retainers sell retainer-support-starter, retainer-support-pro, and retainer-devops. Checkout is INR on a monthly cycle. ${CATALOG_TAX_CARD_NOTE}. Remaining hours can appear on /portal/retainers after fulfillment. Staff burn hours. A 24/7 operations floor is not published.`,
    keywords: [
      'VaultHost retainers',
      'retainer-support-starter',
      'retainer-devops',
      'staff engineering hours',
      'INR retainer India',
    ],
    eyebrow: 'Retainers',
    headline: 'Staff-hour retainers. No 24/7 operations floor is published.',
    intro:
      'Buy a monthly retainer from the plan registry, sign in, and read remaining hours on /portal/retainers when a ledger exists. Open /portal/support with the task. Staff burn hours. A retainer response clock and on-call product are not published.',
    maturity: 'ga',
    honesty:
      'Paid fulfillment writes a service row and tries to open the current UTC month ledger. A renewal extends the service and does not auto-open the next month. Customers cannot burn hours. This landing does not publish a retainer response SLA or a 24/7 NOC.',
    features: [
      { title: 'Three registry SKUs', body: 'retainer-support-starter, retainer-support-pro, and retainer-devops. Catalog hours come from the registry. backup-daily is a separate product.' },
      { title: 'Portal hour ledger', body: 'GET /api/portal/retainers lists this account’s included, used, and remaining hours after sign-in. Empty means no ledger yet.' },
      { title: 'Staff burn the hours', body: 'Request work on /portal/support. Staff record burns. A ticket does not staff a night desk.' },
    ],
    steps: [
      { name: 'Buy a monthly retainer', text: 'Checkout a registry retainer id. Tax follows the buyer billing country. Annual billing is not offered on these SKUs.' },
      { name: 'Read the ledger', text: 'Sign in and open /portal/retainers. Remaining hours appear only after a ledger is opened.' },
      { name: 'Request the work', text: 'Open /portal/support with the task. Staff record hours. A 24/7 operations floor is not published.' },
    ],
    faqs: [
      {
        question: 'Does buying a retainer start a 24/7 desk?',
        answer: 'No. Retainers sell staff hours. There is no 24/7 NOC and no published retainer response SLA.',
      },
      {
        question: 'Where do remaining hours appear?',
        answer: 'Sign in and open /portal/retainers. The API returns this account’s ledgers only.',
      },
    ],
    primaryCta: { href: '/vaulthost/checkout/?plan=retainer-support-pro&billing=monthly', label: 'Start with Support Retainer Pro' },
    secondaryCta: { href: '/portal/retainers/', label: 'Open retainer hours' },
    related: ['/vaulthost/backup', '/vaulthost/pricing', '/portal/support'],
  }),
  landing({
    slug: 'services-hub',
    path: '/vaulthost/services',
    group: 'platform',
    title: 'VaultHost services — shipped landings, INR checkout, inventory desks',
    description:
      'VaultHost services hub lists shipped landings grouped as compute and hosting, storage and data, developer inventory, network and security, account and partner desks, and staff hours. Prices, where shown, come from the plan registry. Cloud desks are tenant inventory until an adapter reports runtime. Deal rooms are signed-in notes. Retainers sell staff hours.',
    keywords: [
      'VaultHost services',
      'INR GST hosting India',
      'VPS DNS storage AI gateway',
      'deal room hosting reseller',
    ],
    eyebrow: 'Catalog',
    headline: 'Shipped VaultHost products, grouped. Each card opens the matching landing.',
    intro:
      'Open compute, data, developer inventory, security, partner, and retainer landings from one index. Paid cards read plan-registry prices. Cloud desks stay inventory until an adapter reports runtime.',
    maturity: 'ga',
    honesty:
      'This hub indexes dedicated landings. It does not attach a live CDN, WAF, isolate, or cluster fleet. Deal rooms are signed-in notes. Retainers are staff hours.',
    features: [
      { title: 'Grouped shipped landings', body: 'Each card opens the honesty landing for that product. Copy matches the child page and nav blurbs.' },
      { title: 'Registry prices where shown', body: 'Paid cards read monthly paise from the plan registry. Tax follows the buyer billing country at checkout.' },
      { title: 'Inventory until runtime', body: 'Cloud desks store signed-in inventory. Runtime adapters report on the desk.' },
    ],
    steps: [
      { name: 'Pick a landing', text: 'Open the product page from the grouped catalog.' },
      { name: 'Checkout or sign in', text: 'Buy a published plan id, then use the portal for inventory and support.' },
    ],
    faqs: [
      {
        question: 'Where do I manage what I bought?',
        answer: 'Sign in to the portal. Services, invoices, deal rooms, retainer hours, and support stay on that account.',
      },
    ],
    primaryCta: { href: '/vaulthost/pricing/', label: 'See pricing' },
    secondaryCta: { href: '/portal/', label: 'Open the portal' },
    related: ['/vaulthost/pricing', '/vaulthost/cloud', '/vaulthost/security', '/vaulthost/retainers'],
  }),
]

/** Existing product URLs that keep custom UI but receive catalog SEO metadata. */
export const EXISTING_SERVICE_SEO: readonly ServiceLanding[] = [
  seoExisting(
    '/vaulthost',
    'VaultHost — premium India-first hosting and cloud desks',
    'VaultHost home lists plan-registry SKUs, INR checkout, tax follows the buyer billing country, India GA ids Pune Mumbai and Delhi NCR, staff fulfillment, signed-in inventory desks, and local engineering support. Cloud desks are tenant inventory until an adapter reports runtime. No competitor undercut table, counted PoP fleet, or published serverless cold-start time.',
    'platform',
    { keywords: ['VaultHost', 'managed hosting India', 'INR GST hosting', 'India VPS', 'data sovereignty hosting'] }
  ),
  seoExisting(
    '/vaulthost/vps',
    'VPS catalog — INR checkout, staff fulfillment',
    'VaultHost VPS SKUs from the plan registry. INR checkout, tax follows the buyer billing country, India GA ids Pune Mumbai and Delhi NCR, staff fulfillment until a node adapter is assigned. Portal service desk after credentials are recorded.',
    'compute',
    { keywords: ['VPS hosting India', 'VaultHost VPS', 'INR VPS checkout', 'managed VPS India', 'VPS portal credentials'] }
  ),
  seoExisting(
    '/vaulthost/shared',
    'Shared hosting — catalog SKUs, INR checkout',
    'Shared hosting SKUs shared-starter, shared-business, and shared-pro from the plan registry. INR checkout, tax follows the buyer billing country, India GA ids Pune Mumbai and Delhi NCR, staff fulfillment until a node adapter is assigned. Certificates are requested on a paid service. Mailboxes and daily backups are separate SKUs.',
    'compute',
    { keywords: ['shared hosting India', 'INR GST shared hosting', 'VaultHost shared hosting', 'managed shared hosting', 'shared hosting portal credentials'] }
  ),
  seoExisting(
    '/vaulthost/cloud',
    'Cloud hub — signed-in inventory desks, INR checkout',
    'VaultHost cloud hub lists shipped inventory desks for storage, databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and AI Gateway. Registry SKUs, INR checkout, tax follows the buyer billing country, signed-in portal paths, and adapter status on the desk. A counted PoP fleet and live global edge runtime are unpublished.',
    'compute',
    { keywords: ['VaultHost cloud hub', 'INR GST cloud desks', 'India cloud inventory', 'VaultHost portal desks'] }
  ),
  seoExisting(
    '/vaulthost/dedicated',
    'Dedicated Metal — catalog SKU, INR checkout',
    'Dedicated Metal from the plan registry. INR checkout, tax follows the buyer billing country, India GA ids Pune Mumbai and Delhi NCR, staff fulfillment until a node adapter is assigned. No facility tour or dedicated network SLA.',
    'compute',
    { keywords: ['dedicated servers India', 'bare metal hosting', 'VaultHost dedicated', 'Dedicated Metal INR'] }
  ),
  seoExisting(
    '/vaulthost/wordpress',
    'Managed WordPress — catalog SKU, INR checkout',
    'Managed WordPress SKU wordpress-managed from the plan registry. INR checkout, tax follows the buyer billing country, India GA ids Pune Mumbai and Delhi NCR, staff fulfillment until a node adapter is assigned. Portal WordPress install after credentials. Catalog staging and backup bullets are labels until fulfillment records them.',
    'compute',
    { keywords: ['managed WordPress hosting India', 'WordPress hosting INR', 'VaultHost WordPress', 'WordPress portal credentials'] }
  ),
  seoExisting(
    '/vaulthost/workers',
    'VaultWorkers — paid account inventory',
    'Paid worker inventory on VaultHost. Runtime status is reported on the cloud console.',
    'compute',
    { keywords: ['VaultWorkers', 'serverless functions India', 'paid edge workers'] }
  ),
  seoExisting(
    '/vaulthost/serverless',
    'VaultHost serverless desks — Workers, Pages, Queues inventory',
    'Umbrella landing for the three signed-in inventory desks. There is no isolate fleet, Pages CDN deploy, live queue broker, or separate serverless SKU.',
    'compute',
    { keywords: ['VaultHost serverless', 'Workers Pages Queues inventory', 'INR cloud desks India'] }
  ),
  seoExisting('/vaulthost/containers', 'Containers', 'Namespace and workload inventory on the portal. A live cluster fleet is not claimed.', 'compute'),
  seoExisting('/vaulthost/pages', 'VaultPages', 'Pages project inventory on VaultHost. A global Pages CDN is not claimed.', 'compute'),
  seoExisting(
    '/vaulthost/dns',
    'VaultDNS — authoritative DNS zones',
    'Create DNS zones and records on this account. Public resolution depends on registrar nameserver delegation.',
    'network',
    { keywords: ['VaultDNS', 'authoritative DNS India', 'managed DNS zones'] }
  ),
  seoExisting(
    '/vaulthost/storage',
    'Object Storage — account file store on this deployment',
    'Account object storage on this deployment, with INR pricing and portal management. Portal uploads stop at 10 MB. Adapter status is reported on the desk.',
    'data',
    { keywords: ['VaultHost object storage', 'INR object storage', 'account file store'] }
  ),
  seoExisting('/vaulthost/kv', 'VaultKV', 'Account key-value namespaces for application config. Not a globally replicated edge KV.', 'data'),
  seoExisting(
    '/vaulthost/database',
    'Database SQL',
    'Connection fields appear after a host is recorded. The query runner stays unattached until a PostgreSQL host and credentials are recorded. Replica counts and edge SQLite are not claimed.',
    'data',
    { keywords: ['VaultHost database SQL', 'managed database connection', 'PostgreSQL MySQL India'] }
  ),
  seoExisting(
    '/vaulthost/managed-databases',
    'Managed Databases',
    'Request PostgreSQL 17 or MySQL 8 inventory on VaultHost. Host details appear after assignment. Redis, PITR, and replicas are not claimed.',
    'data',
    { keywords: ['managed PostgreSQL India', 'managed MySQL INR', 'VaultHost managed database'] }
  ),
  seoExisting(
    '/vaulthost/managed-supabase',
    'VaultBase — no VaultBase SKU; managed-db inventory',
    'VaultHost has no VaultBase catalog SKU, no signed-in VaultBase desk, and no live customer backend of Postgres, auth, realtime, storage, and functions. Paid db-starter, db-pro, and db-enterprise plans store PostgreSQL 17 or MySQL 8 inventory until a host is recorded. The query runner returns 501 until a PostgreSQL host and credentials are recorded. The desk does not return the password. Staff hours are retainers.',
    'data',
    {
      keywords: ['VaultHost VaultBase', 'no VaultBase SKU', 'managed database inventory', 'PostgreSQL MySQL India'],
      related: ['/vaulthost/managed-databases', '/vaulthost/database', '/vaulthost/retainers', '/vaulthost/storage'],
    }
  ),
  seoExisting(
    '/vaulthost/vectorize',
    'Vectorize — no vector SKU; AI Gateway and managed-db inventory',
    'VaultHost has no Vectorize catalog SKU, no signed-in vector desk, no upsert or query API, and no live customer vector index. Paid AI Gateway plans mint chat keys after a live probe. Paid managed-database plans store PostgreSQL 17 or MySQL 8 inventory until a host is recorded. The query runner returns 501 until a PostgreSQL host and credentials are recorded. Staff hours are retainers.',
    'ai',
    {
      keywords: ['VaultHost Vectorize', 'no vector SKU', 'AI Gateway chat keys', 'managed database inventory'],
      related: ['/vaulthost/ai-gateway', '/vaulthost/inference', '/vaulthost/managed-databases', '/vaulthost/retainers'],
    }
  ),
  seoExisting('/vaulthost/queues', 'VaultQueues', 'Queue inventory on the cloud console. A live broker is not claimed.', 'data'),
  seoExisting(
    '/vaulthost/tunnel',
    'VaultTunnel — private ingress tunnels',
    'Create VaultTunnel inventory and hashed tokens. Traffic needs a registered connector when ingress is configured.',
    'network',
    { keywords: ['VaultTunnel', 'private ingress tunnel', 'secure tunnel hosting India'] }
  ),
  landing({
    slug: 'vaulthost-ssl',
    path: '/vaulthost/ssl',
    group: 'network',
    title: 'SSL Certificates',
    description:
      'Buy ssl-dv-starter or request a domain certificate on a paid hosting service. Issuance uses the configured panel or staff. There is no DNS-01 anycast plane.',
    keywords: ['VaultHost certificates', 'HTTPS on hosting India', 'domain certificate request'],
    eyebrow: 'VaultHost certificates',
    headline: 'Certificates on a paid service, issued when the panel accepts the domain',
    intro:
      'A certificate request needs a hosting service with a domain. The configured hosting panel or staff complete issuance. Request rows are stored as issued or failed.',
    maturity: 'ga',
    honesty:
      'ssl-dv-starter is a paid request SKU. There is no custom-certificate upload desk, edge TLS product, or BGP Anycast DNS-01 flow.',
    features: [
      {
        title: 'Tied to a paid service',
        body: 'The service row must already have a domain or hostname. Buying a hosting plan does not mint a certificate by itself.',
      },
      {
        title: 'Panel or staff issuance',
        body: 'When the hosting panel is configured, issuance is requested for that domain. Otherwise staff install the certificate and record the outcome.',
      },
      {
        title: 'Issued or failed',
        body: 'Each attempt is stored as issued or failed. An empty history means nothing was issued.',
      },
    ],
    steps: [
      { name: 'Open the paid service', text: 'Sign in and confirm the service is active and has a domain.' },
      { name: 'Point DNS', text: 'The hostname must resolve to the service. VaultDNS records still need registrar delegation.' },
      { name: 'Request issuance', text: 'Ask staff from Portal Support with the service id. The service console does not show a certificate button.' },
    ],
    faqs: [
      {
        question: 'Can I buy an SSL certificate SKU on this page?',
        answer:
          'Yes. ssl-dv-starter is the paid DV request SKU. Issuance still uses the hosting panel or staff.',
      },
      {
        question: 'Does VaultDNS issue certificates?',
        answer:
          'No. The DNS desk stores zones and records. Issuance is a hosting-panel or staff step after the name points at the service.',
      },
      {
        question: 'Are wildcard or organization-validated certificates self-serve?',
        answer:
          'No. Those are staff requests. See the wildcard and organization-validation notes under the SSL landing.',
      },
    ],
    primaryCta: { href: '/portal/service/', label: 'Open your services' },
    secondaryCta: { href: '/portal/support/', label: 'Ask staff to issue' },
    related: ['/vaulthost/dns', '/vaulthost/domains', '/vaulthost/kb'],
  }),
  seoExisting(
    '/vaulthost/domains',
    'Domain Names',
    'Catalog TLD registration SKUs on VaultHost. Availability is checked when the registrar API answers. Checkout buys 1–10 years. DNS zones are a separate desk and need registrar delegation.',
    'network',
    { keywords: ['VaultHost domains', 'domain registration INR', 'TLD checkout India'] }
  ),
  landing({
    slug: 'vaulthost-ddos',
    path: '/vaulthost/ddos',
    group: 'network',
    title: 'DDoS and availability posture',
    description:
      'VaultHost sells ddos-protect-starter as a paid incident SKU and does not publish scrubbing capacity. The operator gateway rate-limits this website. Customers report incidents from Portal Support with a service id.',
    keywords: ['VaultHost availability', 'hosting incident India', 'report outage VaultHost'],
    eyebrow: 'VaultHost availability',
    headline: 'Incident posture for this platform. Capacity is not published.',
    intro:
      'ddos-protect-starter is the paid incident SKU. There is no published scrubbing network. The API gateway rate-limits this deployment. Customer services use staff incident response.',
    maturity: 'ga',
    honesty:
      'No FlowSpec BGP, anycast scrubbing, mitigation-time claim, attack-size ceiling, or extra DDoS line item is published.',
    features: [
      {
        title: 'Operator rate limits',
        body: 'Auth, REST, and storage on this website are rate-limited at the API gateway. Excess requests receive 429.',
      },
      {
        title: 'Staff incident response',
        body: 'Open Portal Support with the service id, start time, and what you observed. Staff work the paid service.',
      },
      {
        title: 'Inventory desks',
        body: 'WAF and CDN desks store policy. Live blocking and a PoP map stay unpublished until those adapters are attached.',
      },
    ],
    steps: [
      { name: 'Open the paid service', text: 'Sign in and copy the service id from Portal Services.' },
      { name: 'Open a ticket', text: 'Use Portal Support. Include hostname, start time, and observed errors.' },
      { name: 'Read operator status', text: 'The status page probes this website. It is not a customer attack dashboard.' },
    ],
    faqs: [
      {
        question: 'Can I buy DDoS protection as a catalog SKU?',
        answer:
          `Yes. ddos-protect-starter is the paid incident SKU. It does not publish scrubbing capacity. ${CATALOG_TAX_CARD_NOTE}. Incident follow-up is a support ticket.`,
      },
      {
        question: 'Does VaultHost publish a scrubbing capacity or mitigation time?',
        answer:
          'No. Attack-size, mitigation time, and false-positive figures are not in the claims registry and are not published on this landing.',
      },
      {
        question: 'Does the WAF desk stop an attack today?',
        answer:
          'The WAF desk stores detect or block policy for the account. The edge adapter is still later, so live hits and blocking are unpublished.',
      },
    ],
    primaryCta: { href: '/portal/support/', label: 'Open a support ticket' },
    secondaryCta: { href: '/vaulthost/status/', label: 'Platform status' },
    related: ['/vaulthost/waf', '/vaulthost/security', '/vaulthost/kb'],
  }),
  seoExisting(
    '/vaulthost/load-balancer',
    'Load Balancer — no balancer SKU; hosting and CDN inventory',
    'VaultHost has no Load Balancer catalog SKU, no signed-in balancer desk, no origin-pool API, and no live global L4 or L7 plane. CDN plans store one origin URL and cache TTL. Hosting SKUs deliver credentials. This website’s reverse proxy keeps the control plane reachable. Staff hours are retainers.',
    'network',
    {
      keywords: ['VaultHost Load Balancer', 'no balancer SKU', 'CDN origin inventory', 'hosting credentials'],
      related: ['/vaulthost/cdn', '/vaulthost/vps', '/vaulthost/dns', '/vaulthost/retainers'],
    }
  ),
  seoExisting(
    '/vaulthost/bot-management',
    'Bot Management — no bot SKU; WAF policy inventory',
    'VaultHost has no Bot Management catalog SKU, no signed-in bot desk, no bot-score API, and no live challenge fleet. WAF plans store detect or block policy. This website’s API gateway rate-limits the control plane. Staff hours are retainers.',
    'network',
    {
      keywords: ['VaultHost Bot Management', 'no bot SKU', 'WAF policy inventory', 'control plane rate limits'],
      related: ['/vaulthost/waf', '/vaulthost/ddos', '/vaulthost/retainers', '/vaulthost/kb'],
    }
  ),
  seoExisting(
    '/vaulthost/zero-trust',
    'Zero Trust — no access SKU; session, MFA, and org IAM',
    'VaultHost has no Zero Trust catalog SKU, no signed-in access desk, no identity-proxy hostname, no device-posture agent, and no VPN-replacement fleet. Portal access uses a verified session, optional authenticator TOTP, organization membership, and company seats. WAF plans store policy inventory. An onion hostname appears only after staff record it. Staff hours are retainers.',
    'network',
    {
      keywords: ['VaultHost Zero Trust', 'no access SKU', 'portal session MFA', 'organization IAM'],
      related: ['/vaulthost/security', '/vaulthost/waf', '/vaulthost/onion', '/vaulthost/retainers'],
    }
  ),
  seoExisting(
    '/vaulthost/security',
    'Security hub — shipped desks; ISO 27001-aligned',
    'VaultHost security hub maps WAF policy inventory, portal session MFA and org IAM, incident tickets, bot-management honesty, staff-recorded onion hostnames, and retainers. There is no 24/7 SOC, no pentest SKU, and no live WAF fleet. ISO 27001-aligned is the compliance phrase used here. Payments use PCI-DSS compliant payment processing via Razorpay.',
    'network',
    {
      keywords: ['VaultHost security hub', 'WAF policy inventory', 'ISO 27001-aligned', 'incident tickets'],
      related: ['/vaulthost/waf', '/vaulthost/zero-trust', '/vaulthost/ddos', '/vaulthost/bot-management', '/cybersecurity'],
    }
  ),
  seoExisting(
    '/vaulthost/edge',
    'VaultEdge — no Edge SKU; regional inventory desks',
    'VaultHost has no Edge catalog SKU, no signed-in Edge desk, and no live global edge fabric. Child landings cover CDN and WAF policy, Workers and Pages inventory with probes, DNS zones, account KV, and tunnels with a hashed token shown once. India GA checkout ids are pune, mumbai, and delhi. A counted PoP fleet, latency, and cache-hit rate are unpublished.',
    'network',
    {
      keywords: ['VaultHost Edge', 'no Edge SKU', 'regional inventory desks', 'CDN WAF Workers Pages DNS KV tunnels'],
      related: ['/vaulthost/cdn', '/vaulthost/waf', '/vaulthost/workers', '/vaulthost/pages', '/vaulthost/dns', '/vaulthost/kv', '/vaulthost/tunnel'],
    }
  ),
  seoExisting(
    '/vaulthost/ai-gateway',
    'VaultAI Gateway — multi-model API proxy',
    'VaultAI Gateway issues account keys. Completions require a successful gateway probe. Paid entitlement required.',
    'ai',
    { keywords: ['VaultAI Gateway', 'multi-model AI API India', 'AI gateway hosting'] }
  ),
  landing({
    slug: 'vaulthost-inference',
    path: '/vaulthost/inference',
    group: 'ai',
    title: 'VaultAI completions',
    description:
      'Customer chat completions on VaultHost use the AI Gateway desk: account keys, a live adapter probe, and POST /api/v1/ai/chat/completions on this deployment. A separate inference hostname, GPU fleet, and token SLA are not published.',
    keywords: ['VaultAI completions', 'AI gateway keys India', 'VaultHost chat completions', 'INR AI gateway'],
    eyebrow: 'VaultAI',
    headline: 'Chat completions after a live probe, sold as the AI Gateway desk',
    intro:
      'Buy an AI Gateway plan, mint a key on the signed-in desk, and send completions only after the configured gateway answers the health probe. The website assistant is a different surface.',
    maturity: 'beta',
    honesty:
      'LiteLLM is optional and is not in the default stack. Model ids come from the live probe. Cache savings, a counted GPU fleet, and a public ai hostname are not claimed.',
    features: [
      {
        title: 'Account keys',
        body: 'Keys are minted on the portal AI desk. The secret is shown once. Later lists show a prefix only.',
      },
      {
        title: 'Live probe',
        body: 'Runtime status is unconfigured, unreachable, rejected, or operational. Completions stay closed until the probe succeeds.',
      },
      {
        title: 'This deployment',
        body: 'The OpenAI-compatible chat path is on this app. A second public inference hostname is not served.',
      },
    ],
    steps: [
      { name: 'Checkout an AI Gateway plan', text: `Starter and Pro live in the plan registry and bill in INR. ${CATALOG_TAX_CARD_NOTE}.` },
      { name: 'Open the AI desk', text: 'Sign in, mint a key, and store the secret immediately.' },
      { name: 'Wait for an operational probe', text: 'Copy a model id from the live list, then use the playground or the chat path.' },
    ],
    faqs: [
      {
        question: 'Is there a separate inference product or hostname?',
        answer:
          'No. Customer completions use the AI Gateway desk and POST /api/v1/ai/chat/completions on this deployment. A counted GPU catalog is not published.',
      },
      {
        question: 'When can I send a completion?',
        answer:
          'After a paid AI Gateway entitlement, a minted key, and a successful gateway probe. If the adapter is unconfigured or unreachable, completions stay closed.',
      },
      {
        question: 'Is the website assistant the same product?',
        answer:
          'No. Site chat is the assistant plane. Customer keys, playground, and usage records live on the signed-in AI desk.',
      },
    ],
    primaryCta: { href: '/portal/cloud/ai/', label: 'Open the AI desk' },
    secondaryCta: { href: '/vaulthost/ai-gateway/', label: 'AI Gateway landing' },
    related: ['/vaulthost/ai-gateway', '/docs/api', '/vaulthost/kb'],
    planId: 'ai-gateway-starter',
  }),
  seoExisting(
    '/vaulthost/ai-pipelines',
    'AI Pipelines — no pipeline SKU; AI Gateway keys, probe, and playground',
    'VaultHost has no AI pipeline catalog SKU and no visual workflow desk. Paid AI Gateway plans sell account keys, a live adapter probe, and a playground that stays closed until the probe succeeds. Custom orchestration is a quoted support retainer.',
    'ai',
    { keywords: ['VaultHost AI Pipelines', 'no pipeline SKU', 'AI Gateway keys', 'AI Gateway probe'] }
  ),
  landing({
    slug: 'vaulthost-ai-ops',
    path: '/vaulthost/ai-ops',
    group: 'ai',
    title: 'AI Ops — no ops SKU; AI Gateway, dual-control, and retainers',
    description:
      'VaultHost has no AI ops catalog SKU and no signed-in ops desk. Paid AI Gateway plans sell account keys, a live adapter probe, and a playground that stays closed until the probe succeeds. Irreversible mutations use Action Gateway dual-control. Hands-on ops is a quoted retainer.',
    keywords: ['VaultHost AI Ops', 'no AI ops SKU', 'AI Gateway keys', 'Action Gateway dual-control'],
    eyebrow: 'VaultAI',
    headline: 'No native AI operations product. Gateway completions and dual-control for irreversible ops.',
    intro:
      'Buy an AI Gateway plan for completions. Irreversible staff operations need Action Gateway dual-control. Capacity and incident work is a quoted retainer. A predictive scaler and a live GPU ops fleet are not published.',
    maturity: 'beta',
    honesty:
      'There is no AI ops plan id, no 15-minute forecast loop, and no unsupervised autopilot. Completions still need a successful gateway probe.',
    features: [
      {
        title: 'No AI ops SKU',
        body: 'The plan registry has no AI ops category. Checkout rejects ids that are not published.',
      },
      {
        title: 'AI Gateway desk',
        body: 'Paid AI Gateway plans sell account keys, a live probe, and a playground that stays closed until that probe succeeds.',
      },
      {
        title: 'Action Gateway dual-control',
        body: 'Critical mutations need two separate staff approvals. An assistant proposal does not execute a delete on its own.',
      },
    ],
    steps: [
      { name: 'Confirm there is no ops SKU', text: 'Do not check out an AI ops plan id that is not in the registry.' },
      { name: 'Buy an AI Gateway plan', text: `Starter and Pro live in the plan registry and bill in INR. ${CATALOG_TAX_CARD_NOTE}.` },
      { name: 'Use dual-control and retainers', text: 'Irreversible ops stay on the Action Gateway. Hands-on work is a quoted retainer.' },
    ],
    faqs: [
      {
        question: 'Is there a VaultHost AI Ops SKU?',
        answer:
          'No. The plan registry has no AI ops category. The paid AI path is the AI Gateway desk. Hands-on ops is a support or DevOps retainer.',
      },
      {
        question: 'Does VaultHost ship native AI operations or auto-scaling?',
        answer:
          'No. This landing does not publish a predictive scaler, an anomaly product, or an unsupervised autopilot. Completions use the AI Gateway after a live probe.',
      },
      {
        question: 'Can an AI agent mutate infrastructure without a human?',
        answer:
          'No. Irreversible operations use Action Gateway dual-control. Critical deletes need two distinct staff approvals.',
      },
    ],
    primaryCta: { href: '/portal/cloud/ai/', label: 'Open the AI desk' },
    secondaryCta: { href: '/vaulthost/ai-gateway/', label: 'AI Gateway landing' },
    related: ['/vaulthost/ai-gateway', '/vaulthost/retainers', '/vaulthost/kb'],
    planId: 'ai-gateway-starter',
  }),
  seoExisting(
    '/vaulthost/vaultanalytics',
    'VaultAnalytics — first-party event ingest and stored counts',
    'VaultAnalytics Starter from the plan registry. Create a site, store the write key shown once, POST events to the ingest API, and query stored counts. No browser script, no real-user LCP/FID/CLS collector, and no usage-explorer substitute.',
    'platform',
    { keywords: ['VaultAnalytics', 'first-party event ingest', 'analytics-starter', 'VaultHost analytics INR'] }
  ),
  seoExisting(
    '/vaulthost/analytics',
    'Analytics — VaultAnalytics ingest, query, and portal desks',
    'The /vaulthost/analytics landing is the same VaultAnalytics product as /vaulthost/vaultanalytics. Plan id analytics-starter. Event ingest with a write key. Query returns stored counts. Status, hypervisor metrics, and the usage explorer stay on their own desks.',
    'platform',
    { keywords: ['VaultHost analytics', 'analytics-starter', 'event ingest write key', 'stored event counts'] }
  ),
  seoExisting(
    '/vaulthost/vaultgit',
    'VaultGit — no git-host SKU; Pages stores the git remote',
    'VaultHost has no VaultGit catalog SKU, no customer git host, and no built-in Actions. Pages inventory stores an HTTPS git remote. Pipeline paths live on the CI/CD landing. Staff hours are retainers.',
    'platform',
    {
      keywords: ['VaultGit', 'Pages git inventory', 'no git host SKU', 'VaultHost git remote'],
      related: ['/vaulthost/pages', '/vaulthost/ci-cd', '/vaulthost/retainers', '/vaulthost/kb'],
    }
  ),
  seoExisting(
    '/vaulthost/vaultautomation',
    'VaultAutomation — no automation SKU; dual-control, inventory desks, and retainers',
    'VaultHost has no VaultAutomation catalog SKU, no visual workflow canvas, and no signed-in automation desk. Irreversible mutations use Action Gateway dual-control. Adjacent paths are queue and pages inventory plus quoted retainers. A live automation fleet is not published.',
    'platform',
    {
      keywords: ['VaultAutomation', 'no automation SKU', 'Action Gateway dual-control', 'VaultHost retainers'],
      related: ['/vaulthost/retainers', '/vaulthost/queues', '/vaulthost/ci-cd', '/vaulthost/kb'],
    }
  ),
  seoExisting(
    '/vaulthost/vaultchat',
    'VaultChat — no team-chat SKU; portal tickets and assistants',
    'VaultHost has no VaultChat catalog SKU and no live team messaging fleet. Signed-in customers open support tickets and replies at /portal/support. Public pages have a website assistant. After sign-in, the portal assistant can list account rows and open a ticket. Staff hours are retainers.',
    'platform',
    {
      keywords: ['VaultChat', 'portal support tickets', 'website assistant', 'portal assistant'],
      related: ['/vaulthost/retainers', '/docs/ai-agent', '/vaulthost/ai-gateway', '/vaulthost/kb'],
    }
  ),
  seoExisting(
    '/vaulthost/stream',
    'Stream — no video SKU; storage and CDN inventory',
    'VaultHost has no Stream catalog SKU, no signed-in video desk, no transcoder, and no live delivery fleet. Account files sit on the storage desk with a 10 MB portal object cap. CDN plans store cache policy. Staff hours are retainers.',
    'platform',
    {
      keywords: ['VaultHost Stream', 'no video SKU', 'object storage desk', 'CDN policy inventory'],
      related: ['/vaulthost/storage', '/vaulthost/cdn', '/vaulthost/retainers', '/vaulthost/kb'],
    }
  ),
  seoExisting(
    '/vaulthost/images',
    'Images — no image SKU; storage and CDN inventory',
    'VaultHost has no Images catalog SKU, no signed-in image desk, no transform worker, and no live image delivery fleet. Account files sit on the storage desk with a 10 MB portal object cap. CDN plans store cache policy. Staff hours are retainers.',
    'platform',
    {
      keywords: ['VaultHost Images', 'no image SKU', 'object storage desk', 'CDN policy inventory'],
      related: ['/vaulthost/storage', '/vaulthost/cdn', '/vaulthost/retainers', '/vaulthost/kb'],
    }
  ),
  seoExisting(
    '/vaulthost/email',
    'Email hosting — registry SKUs, INR checkout',
    'Email Starter and Email Business from the plan registry. INR checkout, tax follows the buyer billing country, India GA ids Pune Mumbai and Delhi NCR, staff fulfillment until a node adapter is assigned. Mailboxes wait for credential delivery and the stored panel username. Catalog mailbox counts are labels. No live global mail fleet.',
    'platform',
    { keywords: ['business email hosting India', 'VaultHost email INR', 'email-starter email-business', 'mailbox after credentials'] }
  ),
  seoExisting(
    '/vaulthost/email-routing',
    'Email forwarding notes — mailbox after credentials, no routing SKU',
    'VaultHost has no email-routing SKU. Buy email-starter or email-business. Optional forwards wait for credentials and a domain. DNS MX stays with the domain owner. No unlimited aliases and no live inbound worker.',
    'platform',
    { keywords: ['VaultHost email forwarding', 'mailbox forward after credentials', 'MX records domain owner'] }
  ),
  seoExisting(
    '/vaulthost/email/titan',
    'Custom-domain inbox access on VaultHost',
    'Custom-domain mailboxes after a paid Email Starter or Email Business service. Webmail and IMAP are catalog labels. Credentials and DNS come first.',
    'platform',
    { keywords: ['custom domain email India', 'VaultHost mailbox access', 'email-starter webmail IMAP'] }
  ),
  seoExisting(
    '/vaulthost/email/workspace',
    'Team mailboxes on VaultHost',
    'Team mailboxes from Email Starter and Email Business. INR checkout. Tax follows the buyer billing country. Mailboxes wait for credentials. Catalog mailbox counts are labels. No suite SKU.',
    'platform',
    { keywords: ['team email hosting India', 'VaultHost email-business', 'business mailboxes INR GST'] }
  ),
  seoExisting(
    '/vaulthost/monitoring',
    'Monitoring — control-plane probes and honest telemetry',
    'VaultHost has no monitoring catalog SKU. /vaulthost/status probes this website’s control plane, not customer attack traffic. Portal metrics publish CPU, memory, disk, and network only when a hypervisor reports a live sample. Unpublished samples stay null. The usage explorer stores billing meters and does not paint unmetered products as zero.',
    'platform',
    { keywords: ['VaultHost monitoring', 'control plane status probes', 'hypervisor telemetry', 'unpublished metrics stay null'] }
  ),
  seoExisting(
    '/vaulthost/ci-cd',
    'CI/CD — no pipeline SKU; Pages git inventory and staff deploy',
    'VaultHost has no CI/CD catalog SKU and no live pipeline fleet. Pages inventory stores a git remote. A deploy request is a queued row. Builder status is a probe. Live apps use a paid server after credentials, or a quoted DevOps retainer.',
    'platform',
    { keywords: ['VaultHost CI/CD', 'Pages git inventory', 'no pipeline SKU', 'staff deploy'] }
  ),
  seoExisting(
    '/vaulthost/website-builder',
    'Website Builder Starter — catalog SKU, INR checkout',
    'Website Builder Starter from the plan registry. INR checkout. Tax follows the buyer billing country. Staff provision the site until the builder plane is GA. Catalog bullets are one published site, a template library, custom domain, SSL, and India support. No AI site generator or counted template catalog.',
    'platform',
    { keywords: ['website builder starter', 'VaultHost website builder', 'INR website builder India', 'website-builder-starter'] }
  ),
  seoExisting(
    '/vaulthost/pricing',
    'Pricing — plan registry SKUs, INR checkout',
    'VaultHost catalog prices from the plan registry. INR list prices, tax follows the buyer billing country at checkout, India GA checkout ids, local engineering support, and staff fulfillment until a node adapter is assigned. No competitor price table.',
    'platform',
    { keywords: ['VaultHost pricing', 'INR GST hosting India', 'plan registry SKUs', 'VPS price India'] }
  ),
  seoExisting('/vaulthost/kb', 'Knowledge Base', 'Customer guides for VaultHost.', 'knowledge'),
  seoExisting(
    '/vaulthost/plans',
    'VaultHost SKU catalog — dedicated page for every active plan',
    'Every active plan-registry SKU has a dedicated landing with the registry price, checkout path, fulfillment notes, and portal desk. Domain TLDs use /vaulthost/domains/{tld}.',
    'platform',
    { keywords: ['VaultHost SKU catalog', 'plan registry landings', 'dedicated product pages', 'INR checkout SKUs'] }
  ),
  seoExisting(
    '/vaulthost/domains/transfer',
    'Domain transfer request — staff review before NameSilo submit',
    'Sign in to submit a domain transfer authorization code. Staff review the request before NameSilo is charged. This is not an ICANN EPP pipeline.',
    'network',
    { keywords: ['domain transfer VaultHost', 'authorization code transfer', 'NameSilo transfer review'] }
  ),
  seoExisting(
    '/vaulthost/domains/whois',
    'WHOIS notes — public registry RDAP, not a VaultHost registrar lookup',
    'This URL can read a public registry RDAP record. VaultHost is not the registrar of record and does not publish registrant contact data.',
    'network',
    { keywords: ['WHOIS RDAP VaultHost', 'public registry lookup', 'domain registrar record'] }
  ),
  seoExisting(
    '/vaulthost/ssl/wildcard',
    'Wildcard certificates on VaultHost — staff request, no wildcard SKU',
    'Wildcard coverage is a staff request on a paid service. ssl-dv-starter is a DV request SKU and does not include a wildcard price.',
    'network',
    { keywords: ['wildcard certificate VaultHost', 'staff-issued wildcard', 'subdomain HTTPS notes'] }
  ),
  seoExisting(
    '/vaulthost/ssl/comodo',
    'Organization-validated certificates on VaultHost — staff request',
    'There is no OV or EV SKU in the plan registry. Ask staff after a paid hosting service exists. No warranty amount is published here.',
    'network',
    { keywords: ['organization validated certificate', 'OV SSL staff request', 'VaultHost SSL notes'] }
  ),
  seoExisting(
    '/vaulthost/migration',
    'Migration — no migration SKU; destination hosting and staff conversation',
    'VaultHost has no migration catalog SKU, no signed-in migration desk, and no live copy or cutover plane. Buy a destination hosting SKU, wait for staff credentials, then move content yourself or scope staff hours. DNS inventory, mail, and certificates are separate. A contact lead is not a job.',
    'platform',
    {
      keywords: ['VaultHost migration', 'no migration SKU', 'move hosting India', 'INR GST hosting India'],
      related: ['/vaulthost/pricing', '/vaulthost/vps', '/vaulthost/dns', '/vaulthost/retainers'],
    }
  ),
  seoExisting(
    '/vaulthost/compare',
    'Compare VaultHost plans',
    'Compare published VaultHost SKUs from the plan registry. INR checkout, tax follows the buyer billing country, India GA checkout ids, local engineering support, and inventory desks versus live runtime. No competitor price table.',
    'platform',
    {
      keywords: [
        'VaultHost compare plans',
        'INR GST hosting India',
        'VaultHost inventory desks',
        'India-first cloud hosting',
      ],
    }
  ),
  seoExisting(
    '/vaulthost/addons',
    'Add-ons — registry SKUs beside hosting',
    'VaultHost add-ons plane: storage, CDN policy, backup retainer, website builder, static IPv4, SSL, and DDoS incident SKUs from the plan registry. Checkout extras are a separate catalog.',
    'platform',
    { keywords: ['VaultHost add-ons', 'object storage India', 'CDN policy console', 'daily backup retainer'] }
  ),
  seoExisting(
    '/vaulthost/addons/object-storage',
    'Object storage add-on — account file store',
    'Paid storage plans for this deployment’s file store. 10 MB max object. Region names are inventory labels. No zero-egress tariff.',
    'data',
    { keywords: ['VaultHost object storage', 'account file store India'] }
  ),
  seoExisting(
    '/vaulthost/addons/cdn',
    'CDN add-on — cache policy inventory',
    'VaultCDN Starter and Pro store cache policy. A live global CDN, PoP map, and cache hit rates are not published.',
    'network',
    { keywords: ['VaultCDN', 'CDN policy India'] }
  ),
  seoExisting(
    '/vaulthost/addons/backups',
    'Backup add-on — backup-daily staff-scoped retainer',
    'backup-daily from the plan registry. Support confirms coverage. Restore is a ticket. A daily snapshot fleet is not published.',
    'platform'
  ),
  seoExisting(
    '/vaulthost/addons/dedicated-ip',
    'Static IPv4 add-on — dedicated-ip-addon',
    'dedicated-ip-addon from the plan registry. The portal shows an address only after fulfillment records one.',
    'network'
  ),
  seoExisting(
    '/vaulthost/addons/website-builder',
    'Website builder add-on — Builder Starter',
    'website-builder-starter from the plan registry. Manual provision until the builder plane is GA.',
    'platform'
  ),
  seoExisting(
    '/vaulthost/data-centers',
    'Data Centers — India GA checkout and inventory labels',
    'Self-serve hosting checkout offers Pune, Mumbai, and Delhi NCR. Offices, cloud-desk city names, and advisory or roadmap cities are listed separately. A counted PoP fleet and metro ping are not published.',
    'platform',
    { keywords: ['data centers India', 'India hosting region', 'VaultHost location', 'Pune Mumbai Delhi checkout'] }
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
    'RAG pipelines, custom agents, and LLM applications on proprietary data.',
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
    '/cybersecurity',
    'Cybersecurity hub — WAF policy, session IAM, and incident tickets',
    `ELSxGlobal cybersecurity hub maps shipped desks: WAF policy inventory, portal session MFA and org IAM, incident tickets, and retainers. There is no pentest catalog SKU and no 24/7 SOC. Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. Adapter status stays later.`,
    'enterprise',
    {
      keywords: ['cybersecurity desks India', 'WAF policy inventory', 'incident tickets', 'no 24/7 SOC'],
      related: ['/services/cloud-devops/cybersecurity', '/vaulthost/waf', '/vaulthost/ddos', '/vaulthost/zero-trust', '/vaulthost/pricing'],
    }
  ),
  seoExisting(
    '/cloud',
    'Cloud hub — hosting, inventory desks, tickets, and retainers',
    `ELSxGlobal Cloud and DevOps hub maps shipped VaultHost hosting SKUs, managed-database inventory, storage with a 10 MB object cap, DNS inventory, WAF and CDN policy, container namespaces, Portal Support tickets, and staff retainers. Checkout is INR. ${CATALOG_TAX_CARD_NOTE}. A live global fleet is not claimed.`,
    'enterprise',
    {
      keywords: ['VaultHost cloud hub India', 'INR GST hosting inventory', 'managed database inventory', 'WAF CDN policy desks'],
      related: ['/services', '/vaulthost/cloud', '/vaulthost/pricing', '/vaulthost/retainers'],
    }
  ),
  seoExisting(
    '/services/cloud-devops/kubernetes',
    'Kubernetes landing — namespace inventory; no live cluster',
    'ELSxGlobal has no Kubernetes catalog SKU and no live customer cluster fleet. VaultContainers sells namespace and workload inventory on containers-starter and containers-pro. Orchestrator status is reported on the desk. Replica counts and logs stay unpublished. Staff hours are retainers. A contact lead is not a cluster.',
    'enterprise',
    {
      keywords: ['Kubernetes consulting India', 'namespace inventory', 'VaultContainers', 'no live cluster'],
      related: ['/services', '/cloud', '/vaulthost/containers', '/vaulthost/pricing'],
    }
  ),
  seoExisting(
    '/services/cloud-devops/migration',
    'Cloud Migration — no migration SKU; host then staff conversation',
    'ELSxGlobal has no migration catalog SKU, no signed-in migration desk, and no live copy or cutover plane. Buy a destination hosting SKU, wait for staff credentials, then move content yourself or scope staff hours. DNS inventory, mail, and certificates are separate. A contact lead is not a job.',
    'enterprise',
    {
      keywords: ['cloud migration India', 'no migration SKU', 'destination hosting INR GST', 'move hosting India'],
      related: ['/services', '/cloud', '/vaulthost/migration', '/vaulthost/pricing'],
    }
  ),
  seoExisting(
    '/services/cloud-devops/cybersecurity',
    'Cybersecurity landing — WAF policy and incident tickets; no 24/7 SOC',
    'ELSxGlobal has no pentest catalog SKU and no 24/7 SOC. VaultWAF sells detect or block policy inventory on waf-starter. Adapter status stays later. Portal access uses a verified session, optional authenticator TOTP, and organization roles. Incidents go to Portal Support. Staff hours are retainers. A contact lead is not a SOC alert.',
    'enterprise',
    {
      keywords: ['cybersecurity desks India', 'WAF policy inventory', 'incident tickets', 'no 24/7 SOC'],
      related: ['/services', '/cloud', '/vaulthost/waf', '/vaulthost/zero-trust', '/vaulthost/pricing'],
    }
  ),
  seoExisting(
    '/services/erp-crm/sap-integration',
    'ERP integration',
    'Integrations connecting existing ERP systems to SaaS apps, custom frontends, and data platforms.',
    'enterprise',
    {
      keywords: ['ERP integration India', 'legacy ERP connectors', 'enterprise resource integration'],
      related: ['/services', '/erp-crm', '/manuals'],
    }
  ),
  seoExisting(
    '/services/erp-crm/salesforce',
    'CRM customization and integration',
    'Customize, integrate, and extend a CRM so it matches the sales and service process.',
    'enterprise',
    {
      keywords: ['CRM customization India', 'CRM integration', 'CRM implementation'],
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
    'API Manual — public HTTP notes with shipped limits',
    'Public HTTP notes for GET /api/health, GET /api/openapi, AI Gateway chat after a live probe, analytics ingest, and reseller HTTP after staff authorize. Secrets and live customer data are not documented here.',
    'knowledge',
    {
      keywords: ['VaultHost API', 'public HTTP notes', 'OpenAPI catalog'],
      related: ['/docs', '/manuals', '/docs/developer', '/docs/partner'],
    }
  ),
  seoExisting(
    '/docs/developer',
    'Developer Manual — TypeScript client and HTTP notes',
    'Public developer notes for the downloadable TypeScript pack, GET /api/openapi, AI Gateway keys after a live probe, and reseller HTTP after staff authorize. Other language kits are not published.',
    'knowledge',
    {
      keywords: ['VaultHost TypeScript SDK', 'developer manual', 'public HTTP notes'],
      related: ['/docs', '/docs/api', '/docs/partner', '/manuals'],
    }
  ),
  seoExisting(
    '/docs/partner',
    'Partner Manual — reseller HTTP API after staff authorize',
    'Authorized partners call /api/v1/reseller with hashed keys, Idempotency-Key, spend caps, and plan-registry list prices. The office opens after staff authorize. Checkout stays on VaultHost.',
    'knowledge',
    {
      keywords: ['VaultHost partner manual', 'reseller API documentation', 'Idempotency-Key reseller'],
      related: ['/docs', '/partners', '/vaulthost/reseller', '/vaulthost/partner-api'],
    }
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
    'Assistant and AI Gateway manual — dual-control',
    'Website assistant vs portal assistant vs paid AI Gateway desk. Ticket and lead writes are allowlisted. DNS create_record stays confirmation-gated. No unsupervised autopilot.',
    'knowledge',
    { keywords: ['ELSxGlobal website assistant', 'AI Gateway desk', 'Action Gateway dual-control'], related: ['/docs', '/vaulthost/ai-gateway', '/vaulthost/ai-ops'] }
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
    eyebrow: group.charAt(0).toUpperCase() + group.slice(1),
    headline: title,
    intro: description,
    maturity: 'ga',
    features: [
      { title: 'Published scope', body: description },
      { title: 'Catalog and honesty', body: 'Prices, where sold, come from the plan registry. This landing does not invent a live global fleet or an unsourced SLA.' },
      { title: 'Management after start', body: `Customer work continues on the signed-in portal. Staff desks stay behind staff sign-in. ${CONTACT_LINE}` },
    ],
    steps: [
      { name: 'Read this landing', text: `Open ${path} and confirm the shipped scope before you buy or request work.` },
      { name: 'Take the next action', text: 'Sign in to checkout, the portal, or contact sales. Tax follows the buyer billing country on VaultHost checkout.' },
      { name: 'Manage after fulfillment', text: 'Credentials, inventory, and tickets appear on the matching portal or staff desk after they are recorded.' },
    ],
    faqs: [
      {
        question: `How do I start with ${title}?`,
        answer: `Open ${path}, review the plan, then sign in to checkout or the portal. ${CONTACT_LINE}`,
      },
      {
        question: `Where do I manage ${title} after I start?`,
        answer: 'Sign in to the portal desk for this account. Staff fulfillment and inventory stay on the matching admin desk.',
      },
      {
        question: 'Does this page invent a live global fleet?',
        answer: 'No. Hosting SKUs wait for staff fulfillment or an adapter. Cloud desks store signed-in inventory until an adapter reports runtime.',
      },
    ],
    primaryCta: { href: path, label: `Open ${title}` },
    related: extra?.related ?? ['/vaulthost/services', '/vaulthost/pricing', '/vaulthost/kb'],
    noIndex: extra?.noIndex,
  }
}

export const KNOWLEDGE_HUBS: readonly ServiceLanding[] = [
  landing({
    slug: 'docs',
    path: '/docs',
    group: 'knowledge',
    title: 'Documentation hub — shipped manuals, partner HTTP notes, and procedures',
    description:
      'Public index of shipped ELSxGlobal and VaultHost docs. Customer notes, developer and API notes with limits, authorized partner HTTP notes, assistant dual-control, manuals, and SOPs. Secrets stay off this hub.',
    keywords: [
      'VaultHost documentation',
      'customer docs',
      'reseller HTTP notes',
      'API notes',
      'ELSxGlobal docs hub',
    ],
    eyebrow: 'Documentation',
    headline: 'Shipped docs, grouped. Each card opens a live page.',
    intro:
      'This hub indexes customer notes, developer and API notes with shipped limits, authorized partner HTTP notes, assistant and dual-control notes, product manuals, and operating procedures. Secrets and internal hostnames stay off this page.',
    maturity: 'ga',
    honesty:
      'This page indexes shipped docs. It does not provision a server. Partner notes describe hashed reseller keys after staff authorize. API notes are not a live playground with real keys.',
    features: [
      { title: 'Customer and assistant notes', body: 'SLA target, ISO 27001-aligned wording, PCI-DSS via Razorpay, and dual-control for assistants.' },
      { title: 'Partner HTTP notes', body: 'Hashed keys, Idempotency-Key, spend caps, and list-price orders after staff authorize.' },
      { title: 'Manuals and procedures', body: 'Manuals explain how to use products. /sops names who runs each procedure.' },
    ],
    steps: [
      { name: 'Pick the card', text: 'Open the docs page that matches the work.' },
      { name: 'Use the live path', text: 'Customers use checkout and the portal. Partners wait until staff authorize the office.' },
    ],
    faqs: [
      {
        question: 'Does this hub run checkout?',
        answer: 'No. This index points at shipped docs. Checkout and the portal are where the work happens.',
      },
      {
        question: 'What compliance wording do you use?',
        answer: 'VaultHost uses ISO 27001-aligned controls. Payments use PCI-DSS compliant payment processing via Razorpay.',
      },
    ],
    primaryCta: { href: '/manuals/', label: 'Product manuals' },
    secondaryCta: { href: '/sops/', label: 'Operating procedures' },
    related: ['/manuals', '/sops', '/docs/customer', '/docs/partner'],
  }),
  landing({
    slug: 'partners',
    path: '/partners',
    group: 'channel',
    title: 'Partner programs — apply, then staff authorize',
    description:
      'Apply as a reseller, infrastructure collaborator, or delivery partner with jurisdiction tax identity. India reseller records need GSTIN. Staff authorize an active reseller on a registered portal user. Buying reseller-hosting-starter does not unlock the office. Storefront checkout stays on VaultHost at list prices.',
    keywords: [
      'VaultHost partner apply',
      'reseller-hosting-starter',
      'staff authorize reseller',
      'partner GSTIN',
      'ELSxGlobal partner programs',
    ],
    eyebrow: 'Partners',
    headline: 'Apply, then staff authorize. No public commission table is published.',
    intro:
      'POST /api/partners/apply stores a pending application. Staff review it. A reseller office opens only after staff authorize an active reseller on a registered portal user. The storefront slug shows registry list prices. Checkout stays on VaultHost.',
    maturity: 'ga',
    honesty:
      'Applying does not unlock /portal/reseller. Buying the reseller SKU writes a paid service row and does not mint an office. A public commission rate, wholesale discount, custom-domain merchant-of-record checkout, and automatic bank payouts are not published.',
    features: [
      { title: 'Apply with tax identity', body: 'India reseller records require GSTIN. Other jurisdictions need a local tax identity. The form stores a pending row.' },
      { title: 'Staff authorize the office', body: 'Staff create an active reseller on a registered portal user. The contact email must already belong to that user.' },
      { title: 'List-price storefront', body: 'After authorization, /r/[slug] shows brand kit and registry list prices. Checkout stays on VaultHost.' },
    ],
    steps: [
      { name: 'Apply', text: 'Submit the partner form with jurisdiction tax identity.' },
      { name: 'Wait for staff', text: 'Staff review the application and authorize an active reseller when the contact is a portal user.' },
      { name: 'Open the office', text: 'Sign in at /portal/reseller. A storefront slug is optional. List prices stay on the registry.' },
    ],
    faqs: [
      {
        question: 'Does applying unlock the reseller office?',
        answer: 'No. Staff review the application and authorize an active reseller separately. Buying reseller-hosting-starter does not skip that step.',
      },
      {
        question: 'Is there a published commission rate?',
        answer: 'No. Margin lives on the authorized reseller record. This page does not publish a commission table or a wholesale discount.',
      },
    ],
    primaryCta: { href: '/partners/#apply', label: 'Apply as a partner' },
    secondaryCta: { href: '/vaulthost/reseller/', label: 'Reseller landing' },
    related: ['/vaulthost/reseller', '/vaulthost/partner-api', '/manuals'],
    planId: 'reseller-hosting-starter',
  }),
  landing({
    slug: 'sops',
    path: '/sops',
    group: 'knowledge',
    title: 'Operating procedures — customer, partner, and staff runbooks',
    description:
      'Public index of shipped ELSxGlobal and VaultHost procedures. Customers pay, wait for credentials, and open tickets. Partners use authorized desks. Staff verify deploys, keep a nightly dump, and deliver credentials. Default fulfillment is staff-managed.',
    keywords: ['VaultHost SOP', 'hosting runbooks', 'reseller operating procedures', 'ELSxGlobal operating procedures'],
    eyebrow: 'SOPs',
    headline: 'Shipped operating procedures, grouped. Each card names who runs the work.',
    intro:
      'This index lists customer, authorized-partner, and staff procedures that exist in the product and operator docs. Customer work is checkout and the portal. Secrets stay off this page.',
    maturity: 'ga',
    honesty:
      'This page indexes procedures. It does not restore a database or open a 24/7 operations floor. Default fulfillment is staff-managed until a node adapter is assigned.',
    features: [
      { title: 'Customer and partner steps', body: 'Checkout, credentials, DNS delegation, tickets, backup restore requests, retainer hours, and authorized reseller desks.' },
      { title: 'Staff and operator steps', body: 'Deploy verification, health order, nightly dump, credential delivery, dual-control, and incident response stay with staff.' },
      { title: 'No secrets', body: 'Passwords, keys, dump files, and internal hostnames stay off the public SOP index.' },
    ],
    steps: [
      { name: 'Pick the card', text: 'Open the procedure that matches the work and confirm who runs it.' },
      { name: 'Use the live path', text: 'Customers use checkout and the portal. Staff use operator and admin desks.' },
    ],
    faqs: [
      {
        question: 'Are SOPs a substitute for the portal?',
        answer: 'No. This index names the procedure. Checkout, the portal, and staff desks are where the work happens.',
      },
    ],
    primaryCta: { href: '/portal/sops/', label: 'Signed-in guides' },
    secondaryCta: { href: '/vaulthost/kb/', label: 'Knowledge base' },
    related: ['/manuals', '/docs', '/vaulthost/services'],
  }),
  landing({
    slug: 'manuals',
    path: '/manuals',
    group: 'knowledge',
    title: 'Product manuals — how to use shipped VaultHost desks',
    description:
      'Public index of shipped ELSxGlobal and VaultHost manuals. Customers follow checkout, credentials, DNS, storage, and support. Partners use authorized desks. /sops names who runs each procedure. Default fulfillment is staff-managed.',
    keywords: ['VaultHost manuals', 'portal desk guides', 'checkout credentials DNS', 'ELSxGlobal product manuals'],
    eyebrow: 'Manuals',
    headline: 'Shipped product manuals, grouped. Each card opens a live guide.',
    intro:
      'This index lists customer, authorized-partner, developer, and staff-safe manuals for products that exist. Manuals explain how to use checkout and the portal. /sops names who runs each procedure. Secrets stay off this page.',
    maturity: 'ga',
    honesty:
      'This page indexes manuals. It does not provision a server or restore a database. Default fulfillment is staff-managed until a node adapter is assigned.',
    features: [
      { title: 'Customer and desk guides', body: 'Checkout, credentials, DNS delegation, storage, tickets, invoices, backup restore requests, and signed-in cloud desks.' },
      { title: 'Partner and developer notes', body: 'Authorized reseller office, partner HTTP notes, TypeScript client, and public docs pages with shipped limits.' },
      { title: 'Not the SOP index', body: 'Manuals explain how to use products. /sops names who runs each procedure. Secrets stay off both public indexes.' },
    ],
    steps: [
      { name: 'Pick the card', text: 'Open the manual that matches the product and follow the live guide.' },
      { name: 'Use the live path', text: 'Customers use checkout and the portal. Partners wait until staff authorize the office.' },
    ],
    faqs: [
      {
        question: 'How is /manuals different from /sops?',
        answer: 'Manuals explain how to use shipped products. /sops names who runs each procedure. Neither page provisions a server.',
      },
    ],
    primaryCta: { href: '/vaulthost/kb/', label: 'Knowledge base' },
    secondaryCta: { href: '/sops/', label: 'Operating procedures' },
    related: ['/sops', '/vaulthost/kb', '/docs/customer', '/vaulthost/services'],
  }),
]

const BY_PATH = new Map<string, ServiceLanding>()
for (const item of [
  ...SERVICE_LANDINGS,
  ...EXISTING_SERVICE_SEO,
  ...KNOWLEDGE_HUBS,
  ...ENTERPRISE_SERVICE_SEO,
  ...DOCS_SEO,
  ...listMarketingLandings(),
]) {
  BY_PATH.set(item.path, item)
}

export function getServiceLanding(path: string): ServiceLanding | undefined {
  const normalized = path.replace(/\/+$/, '') || '/'
  return BY_PATH.get(normalized) ?? getProductLanding(normalized)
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
    ...listMarketingLandings(),
    ...listProductLandings(),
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
