/**
 * Public thought-leadership posts — real routes under /blog/[slug].
 * Founder rules: no invented clients/logos; ISO 27001-aligned not certified;
 * payments via Razorpay are PCI-DSS compliant processing; premium not budget.
 */

export type BlogCategory =
  | 'Cloud & hosting'
  | 'Security & compliance'
  | 'Reseller & partners'
  | 'Architecture'
  | 'Operations';

export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  category: BlogCategory;
  /** ISO date */
  publishedAt: string;
  author: string;
  readingMinutes: number;
  keywords: string[];
  sections: Array<{ heading: string; body: string[] }>;
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: 'inr-gst-hosting-and-data-residency',
    title: 'Why we bill hosting in INR with GST—and what that means for residency',
    description:
      'VaultHost prices and invoices in INR. Tax follows the buyer billing country at checkout. How that maps to Indian billing, residency expectations, and what we do not invent about hyperscaler parity.',
    category: 'Cloud & hosting',
    publishedAt: '2026-03-12',
    author: 'ELSxGlobal Engineering',
    readingMinutes: 7,
    keywords: ['INR GST hosting', 'India cloud billing', 'data residency India'],
    sections: [
      {
        heading: 'INR as the commercial language',
        body: [
          'VaultHost list prices live in paise in a single plan registry. Checkout applies GST for Indian billing. Partners and finance teams get invoices that match how Indian companies actually close books—not a USD-only cloud bill with a converter glued on.',
          'We do not market “3–5% below AWS.” Premium positioning is sovereignty, local engineering support, and transparent INR+GST—not a race to the bottom.',
        ],
      },
      {
        heading: 'Residency without theater',
        body: [
          'Choosing India-first delivery and Mumbai/Pune operational presence is a product decision. We document fulfillment honesty (manual credential delivery vs adapter-backed nodes) instead of claiming global PoP maps we do not operate.',
          'If a workload needs a specific jurisdiction or contractual residency clause, that belongs in the order and legal path—not in a marketing badge.',
        ],
      },
    ],
  },
  {
    slug: 'atomic-order-claim-two-payment-paths',
    title: 'One atomic claim, two payment paths, zero double provisioning',
    description:
      'Browser verify and Razorpay webhooks can fire together. VaultHost uses claim_order_for_fulfillment so only one worker provisions.',
    category: 'Architecture',
    publishedAt: '2026-03-18',
    author: 'ELSxGlobal Engineering',
    readingMinutes: 6,
    keywords: ['order fulfillment', 'Razorpay webhook', 'idempotent provisioning'],
    sections: [
      {
        heading: 'The race is normal',
        body: [
          'After payment, the browser calls verify and Razorpay calls the webhook. Both are correct. Without an atomic claim, two workers would provision the same order.',
          'Our invariant: UPDATE … WHERE status IN pending states RETURNING *. Winner fulfills. Loser returns already fulfilled. Coupons and credits commit only after claim.',
        ],
      },
      {
        heading: 'Why partners should care',
        body: [
          'Reseller-attributed orders use the same claim path. Commission accrual happens after successful claim—not at checkout create—so ledgers stay honest under retries.',
        ],
      },
    ],
  },
  {
    slug: 'iso-27001-aligned-single-server-control-plane',
    title: 'ISO 27001-aligned operations on a single-server SaaS control plane',
    description:
      'What “aligned” means for ELSxGlobal today: JWT verification, privilege from app_metadata, Action Gateway dual-control, audit logs—not a certificate we have not earned.',
    category: 'Security & compliance',
    publishedAt: '2026-04-02',
    author: 'ELSxGlobal Security',
    readingMinutes: 8,
    keywords: ['ISO 27001-aligned', 'Action Gateway', 'JWT getUser'],
    sections: [
      {
        heading: 'Aligned ≠ certified',
        body: [
          'We say ISO 27001-aligned for control design and operating practice. We do not claim ISO 27001 Certified until an accredited body says so.',
          'Payments: PCI-DSS compliant payment processing via Razorpay. We do not store card PANs in VaultHost.',
        ],
      },
      {
        heading: 'Controls that ship in product',
        body: [
          'Auth decisions use supabase.auth.getUser() (signature verified). Admin role is read from app_metadata only. Secrets compare with timing-safe equality. Tier-3 actions need dual staff approval.',
          'Public APIs never leak internal hostnames or raw Postgres errors. That is boring on purpose.',
        ],
      },
    ],
  },
  {
    slug: 'premium-managed-hosting-india-honest-fulfillment',
    title: 'Premium managed hosting in India: sovereignty and honest fulfillment modes',
    description:
      'Manual vs auto fulfillment, credential delivery, and why empty admin inventory means nothing is simulated.',
    category: 'Operations',
    publishedAt: '2026-04-10',
    author: 'VaultHost Ops',
    readingMinutes: 6,
    keywords: ['managed hosting India', 'fulfillment mode', 'credential delivery'],
    sections: [
      {
        heading: 'Mode honesty',
        body: [
          'Default fulfillment can be manual: staff deliver credentials after payment. Auto mode requires healthy infrastructure nodes and adapters (Proxmox, Hestia, Pterodactyl, CyberPanel).',
          'Admin consoles show live rows. Empty means not provisioned yet—not a demo dataset.',
        ],
      },
      {
        heading: 'Local engineering support',
        body: [
          'Support clocks, macros, and CSAT ship in the control plane. Contact details always resolve from a single registry so phone and email never drift across pages.',
        ],
      },
    ],
  },
  {
    slug: 'reseller-dual-track-ledger',
    title: 'Reseller economics without a race to the bottom: dual-track ledger',
    description:
      'Commission payable is not credit used. How VaultHost partners accrue, payout, and API-order without inventing wholesale fantasy.',
    category: 'Reseller & partners',
    publishedAt: '2026-04-22',
    author: 'ELSxGlobal Partnerships',
    readingMinutes: 7,
    keywords: ['reseller ledger', 'partner commission', 'VaultHost reseller'],
    sections: [
      {
        heading: 'Two tracks',
        body: [
          'Commission payable is platform liability to the partner. Credit used is receivable when wholesale credit funds work. Mixing them is how partner programs go corrupt.',
          'Ledger posts are append-only. Staff record payouts with GST/TDS/UTR fields; bank rails are operational, not fake “instant payout” UI.',
        ],
      },
      {
        heading: 'API-grade partners',
        body: [
          'Partners mint scoped API keys with spend caps and Idempotency-Key on mutations. Catalog prices always come from the plan registry—no silent SKU overrides in the API.',
        ],
      },
    ],
  },
  {
    slug: 'razorpay-pci-what-we-store',
    title: 'PCI-DSS via Razorpay: what VaultHost stores and what it never touches',
    description:
      'Card data stays with Razorpay. VaultHost stores order ids, payment ids, and HMAC-verified events—not PANs.',
    category: 'Security & compliance',
    publishedAt: '2026-05-01',
    author: 'ELSxGlobal Security',
    readingMinutes: 5,
    keywords: ['Razorpay PCI-DSS', 'payment security India', 'hosting checkout'],
    sections: [
      {
        heading: 'Boundary',
        body: [
          'Checkout creates a Razorpay order. The browser opens Razorpay’s modal. Verify and webhooks check HMAC with timing-safe compares.',
          'We keep hosting_orders, payment references, and invoices. We do not keep card numbers. That is the correct split for a hosting control plane.',
        ],
      },
    ],
  },
  {
    slug: 'adapter-backed-ops-roadmap',
    title: 'From credential delivery to adapter-backed power ops',
    description:
      'How ProvisioningEngine adapters enable start/stop/snapshot when nodes are healthy—and why VMware/RHEL remain an explicit later wave.',
    category: 'Operations',
    publishedAt: '2026-05-14',
    author: 'VaultHost Ops',
    readingMinutes: 6,
    keywords: ['Proxmox provisioning', 'hosting power ops', 'HestiaCP'],
    sections: [
      {
        heading: 'What works today',
        body: [
          'When infrastructure nodes are configured, admin power ops can call adapters for start, stop, restart, snapshot, and suspend paths that the adapter implements.',
          'Connectors advertise honesty: inventory-only vs live health. We prefer an empty panel over a simulated green light.',
        ],
      },
      {
        heading: 'What is deferred',
        body: [
          'VMware and RHEL-centric adapters are tracked as a later wave—not soft-launched as available. Partners should plan against shipped adapters only.',
        ],
      },
    ],
  },
  {
    slug: 'india-uae-delivery-presence',
    title: 'India and UAE delivery presence—without inventing datacenter logos',
    description:
      'Offices and support presence from the locations registry. How we talk about geography without fake PoP theater.',
    category: 'Cloud & hosting',
    publishedAt: '2026-05-28',
    author: 'ELSxGlobal',
    readingMinutes: 5,
    keywords: ['ELSxGlobal locations', 'India UAE support', 'VaultHost regions'],
    sections: [
      {
        heading: 'Registry over folklore',
        body: [
          'Office and contact geography live in a locations registry with phones from the contact SSOT. Marketing pages must not invent facility logos or “attested” capacity numbers.',
          'When we expand capacity, claims enter the claims registry with status verified, estimated, target, or roadmap—never founder-attested fiction.',
        ],
      },
    ],
  },
];

export function listBlogPosts(): BlogPost[] {
  return [...BLOG_POSTS].sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
}

export function getBlogPost(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((p) => p.slug === slug);
}

export function listBlogCategories(): BlogCategory[] {
  return Array.from(new Set(BLOG_POSTS.map((p) => p.category)));
}
