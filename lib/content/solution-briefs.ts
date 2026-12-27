/**
 * Solution briefs — industry patterns without invented client names or fake metrics.
 * Use verified claims from lib/claims only when citing numbers.
 */

export type SolutionBrief = {
  slug: string;
  industry: string;
  title: string;
  summary: string;
  challenges: string[];
  approach: string[];
  outcomesHonest: string[];
  hrefs: Array<{ label: string; href: string }>;
};

export const SOLUTION_BRIEFS: SolutionBrief[] = [
  {
    slug: 'regulated-india-workloads',
    industry: 'Regulated / BFSI-adjacent',
    title: 'India-billed infrastructure for regulated-minded teams',
    summary:
      'Teams that need INR+GST invoices, clear residency conversations, and PCI-aware payment boundaries without hyperscaler marketing theater.',
    challenges: [
      'USD-only cloud bills that finance cannot map cleanly to Indian GST',
      'Unclear where card data lives during checkout',
      'Support that cannot explain fulfillment mode (manual vs adapter)',
    ],
    approach: [
      'VaultHost plan registry in paise. Tax follows buyer country at checkout',
      'Razorpay for PCI-DSS compliant payment processing; no PAN storage in-app',
      'Atomic order claim so verify + webhook never double-provision',
    ],
    outcomesHonest: [
      'Finance-ready INR invoices and hosting_invoices rows for GST export',
      'Documented fulfillment plane (manual credential delivery or node-backed auto)',
      'No invented “certified everywhere” badges—ISO 27001-aligned controls only',
    ],
    hrefs: [
      { label: 'VaultHost pricing', href: '/vaulthost/pricing' },
      { label: 'INR + GST article', href: '/blog/inr-gst-hosting-and-data-residency' },
    ],
  },
  {
    slug: 'agency-reseller-growth',
    industry: 'Agencies & MSPs',
    title: 'Reseller growth with a dual-track ledger',
    summary:
      'Partners who sell VaultHost need commission vs credit separation, API keys with spend caps, and staff-recorded payouts with GST/TDS fields.',
    challenges: [
      'Partner portals that mix credit and commission into one fake “wallet”',
      'No idempotent API for placing customer orders',
      'White-label promises without a merchant-of-record path',
    ],
    approach: [
      'Authorize reseller after portal user exists; margin on account',
      'Portal console + /api/v1/reseller with Idempotency-Key',
      'Append-only ledger; payouts recorded with UTR—not simulated bank rails',
    ],
    outcomesHonest: [
      'Attributed orders and services in the reseller subtree',
      'Scoped API keys (read / provision / billing) with optional caps',
      'White-label custom domain remains an explicit later MoR track—not soft-launched',
    ],
    hrefs: [
      { label: 'Partner programs', href: '/partners' },
      { label: 'Reseller ledger article', href: '/blog/reseller-dual-track-ledger' },
      { label: 'Reseller KB', href: '/vaulthost/kb/reseller-console-guide' },
    ],
  },
  {
    slug: 'product-analytics-first-party',
    industry: 'SaaS builders',
    title: 'First-party product analytics without a Mixpanel dependency',
    summary:
      'Product teams that want event ingest and site registries inside the VaultHost control plane—VaultAnalytics is first-party; Mixpanel is excluded as a competitor path.',
    challenges: [
      'Shipping PII to third-party analytics by default',
      'No admin/portal surface for owned event counts',
      'SDK drift from the public OpenAPI',
    ],
    approach: [
      'analytics_sites / events tables with ingest and query APIs',
      'Admin + portal modules for sites and counts',
      'Publishable SDK package with OpenAPI parity checks in CI',
    ],
    outcomesHonest: [
      'Owned event pipeline on the same Postgres plane',
      'Honest empty states until sites are created',
      'No “we’re a Mixpanel clone” positioning—different product boundary',
    ],
    hrefs: [
      { label: 'VaultAnalytics', href: '/vaulthost/vaultanalytics' },
      { label: 'Knowledge base', href: '/vaulthost/kb' },
    ],
  },
  {
    slug: 'ops-dual-control',
    industry: 'Platform / SRE',
    title: 'Dual-control ops for irreversible actions',
    summary:
      'Teams that need Tier-3 approvals, connector honesty, and SOP runbooks synced into the admin desk—not a chat-ops free-for-all.',
    challenges: [
      'Destructive actions with a single staff click',
      'Green “healthy” badges for connectors that are inventory-only',
      'Runbooks living in Notion while production drifts',
    ],
    approach: [
      'Action Gateway tiers with dual-control for critical intents',
      'Universal connector registry with health honesty',
      'Platform SOPs registry + admin/portal surfaces',
    ],
    outcomesHonest: [
      'Pending approvals queue and audit trail',
      'Connectors labeled for what they can actually do',
      'Runbooks addressable from /admin/sops and /portal/sops',
    ],
    hrefs: [
      { label: 'Architecture: atomic claim', href: '/blog/atomic-order-claim-two-payment-paths' },
      { label: 'ISO-aligned controls', href: '/blog/iso-27001-aligned-single-server-control-plane' },
    ],
  },
];

export function listSolutionBriefs(): SolutionBrief[] {
  return SOLUTION_BRIEFS;
}

export function getSolutionBrief(slug: string): SolutionBrief | undefined {
  return SOLUTION_BRIEFS.find((b) => b.slug === slug);
}
