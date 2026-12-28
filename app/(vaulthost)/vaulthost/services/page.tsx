import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { JsonLd } from '@/components/seo/JsonLd';
import { ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { buildItemListJsonLd } from '@/lib/metadata';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

type HubCard = {
  title: string;
  href: string;
  blurb: string;
  planId?: string;
};

type HubGroup = {
  id: string;
  heading: string;
  lead: string;
  cards: HubCard[];
};

const GROUPS: HubGroup[] = [
  {
    id: 'compute',
    heading: 'Compute and hosting',
    lead: 'Catalog SKUs from the plan registry. Checkout is INR. Tax follows the buyer billing country. Default fulfillment is staff-managed until a node adapter is assigned.',
    cards: [
      { title: 'VPS Hosting', href: '/vaulthost/vps/', blurb: 'Catalog SKUs, staff fulfillment', planId: 'vps-nano' },
      { title: 'Dedicated Metal', href: '/vaulthost/dedicated/', blurb: 'Catalog SKU, staff fulfillment', planId: 'dedicated-metal' },
      { title: 'Shared Hosting', href: '/vaulthost/shared/', blurb: 'Catalog SKUs, staff fulfillment', planId: 'shared-starter' },
      { title: 'WordPress', href: '/vaulthost/wordpress/', blurb: 'Catalog SKU, staff fulfillment', planId: 'wordpress-managed' },
      { title: 'Cloud Hosting', href: '/vaulthost/cloud/', blurb: 'Signed-in inventory desks' },
      { title: 'Email Hosting', href: '/vaulthost/email/', blurb: 'Registry SKUs, mailboxes after credentials', planId: 'email-starter' },
      { title: 'Email forwarding', href: '/vaulthost/email-routing/', blurb: 'Mailbox forwards after credentials' },
      { title: 'Website Builder', href: '/vaulthost/website-builder/', blurb: 'Registry SKU, staff provision until GA', planId: 'website-builder-starter' },
      { title: 'Data Centers', href: '/vaulthost/data-centers/', blurb: 'India GA checkout and labels' },
    ],
  },
  {
    id: 'data',
    heading: 'Storage and data',
    lead: 'Account files, managed-database inventory, and backup coverage sit on signed-in or staff-scoped desks. A live snapshot fleet is not published.',
    cards: [
      { title: 'Object Storage', href: '/vaulthost/storage/', blurb: 'Account file store on this deployment', planId: 'storage-starter' },
      { title: 'Backup retainer', href: '/vaulthost/backup/', blurb: 'Staff-scoped retainer; no snapshot fleet', planId: 'backup-daily' },
      { title: 'KV Store', href: '/vaulthost/kv/', blurb: 'Account key-value; not edge KV', planId: 'kv-starter' },
      { title: 'Database SQL', href: '/vaulthost/database/', blurb: 'Connection fields and query status' },
      { title: 'Managed DB', href: '/vaulthost/managed-databases/', blurb: 'Postgres and MySQL inventory', planId: 'db-starter' },
      { title: 'VaultBase', href: '/vaulthost/managed-supabase/', blurb: 'No VaultBase SKU; managed-db inventory' },
      { title: 'Vectorize', href: '/vaulthost/vectorize/', blurb: 'No vector SKU; AI Gateway and DB inventory' },
      { title: 'Queues', href: '/vaulthost/queues/', blurb: 'Queue inventory; broker on the desk', planId: 'queues-starter' },
    ],
  },
  {
    id: 'developer',
    heading: 'Developer inventory',
    lead: 'Signed-in desks store inventory. Runtime, builders, and brokers report on the desk. A live global isolate or Pages CDN fleet is not published.',
    cards: [
      { title: 'VaultWorkers', href: '/vaulthost/workers/', blurb: 'Worker inventory; runtime on the desk', planId: 'workers-starter' },
      { title: 'Serverless', href: '/vaulthost/serverless/', blurb: 'Workers, Pages, and Queues desks' },
      { title: 'Containers', href: '/vaulthost/containers/', blurb: 'Namespace inventory; no live cluster', planId: 'containers-starter' },
      { title: 'VaultPages', href: '/vaulthost/pages/', blurb: 'Project inventory; queued deploy', planId: 'pages-starter' },
      { title: 'DNS', href: '/vaulthost/dns/', blurb: 'Zone inventory; registrar delegation', planId: 'dns-starter' },
      { title: 'Tunnel', href: '/vaulthost/tunnel/', blurb: 'Hashed token once; connector required', planId: 'tunnel-starter' },
      { title: 'AI Gateway', href: '/vaulthost/ai-gateway/', blurb: 'Account keys; completions after probe', planId: 'ai-gateway-starter' },
      { title: 'AI Inference', href: '/vaulthost/inference/', blurb: 'Completions after a live probe' },
      { title: 'AI Pipelines', href: '/vaulthost/ai-pipelines/', blurb: 'No pipeline SKU; AI Gateway desk' },
      { title: 'AI Ops', href: '/vaulthost/ai-ops/', blurb: 'No ops SKU; Gateway and dual-control' },
      { title: 'VaultAnalytics', href: '/vaulthost/vaultanalytics/', blurb: 'First-party event ingest and stored counts', planId: 'analytics-starter' },
      { title: 'VaultGit', href: '/vaulthost/vaultgit/', blurb: 'No git SKU; Pages git inventory' },
      { title: 'CI/CD', href: '/vaulthost/ci-cd/', blurb: 'No pipeline SKU; Pages git inventory' },
      { title: 'VaultAutomation', href: '/vaulthost/vaultautomation/', blurb: 'No automation SKU; dual-control and retainers' },
      { title: 'Monitoring', href: '/vaulthost/monitoring/', blurb: 'Status probes and honest telemetry' },
    ],
  },
  {
    id: 'security',
    heading: 'Network and security',
    lead: 'Policy inventory, session IAM, and incident tickets. Live WAF blocking, a counted PoP map, and a 24/7 SOC are not published. ISO 27001-aligned is the compliance phrase.',
    cards: [
      { title: 'Security hub', href: '/vaulthost/security/', blurb: 'Shipped desks; ISO 27001-aligned' },
      { title: 'VaultCDN', href: '/vaulthost/cdn/', blurb: 'Origin, domain, and cache TTL inventory', planId: 'cdn-starter' },
      { title: 'VaultWAF', href: '/vaulthost/waf/', blurb: 'Detect or block policy inventory', planId: 'waf-starter' },
      { title: 'Onion hosting', href: '/vaulthost/onion/', blurb: 'Staff-recorded hostname inventory', planId: 'onion-hosting-starter' },
      { title: 'DDoS Protection', href: '/vaulthost/ddos/', blurb: 'Incident tickets, no published capacity' },
      { title: 'Load Balancer', href: '/vaulthost/load-balancer/', blurb: 'No LB SKU; hosting and CDN inventory' },
      { title: 'Bot Management', href: '/vaulthost/bot-management/', blurb: 'No bot SKU; WAF policy inventory' },
      { title: 'Zero Trust', href: '/vaulthost/zero-trust/', blurb: 'No ZT SKU; session, MFA, and org IAM' },
      { title: 'SSL Certificates', href: '/vaulthost/ssl/', blurb: 'Request on a paid service' },
      { title: 'Edge hub', href: '/vaulthost/edge/', blurb: 'No Edge SKU; regional inventory desks' },
      { title: 'Domains', href: '/vaulthost/domains/', blurb: 'Catalog TLD checkout' },
    ],
  },
  {
    id: 'account',
    heading: 'Account and partner',
    lead: 'One VaultHost login covers portal desks, signed-in rooms, and partner inventory after staff authorize a reseller.',
    cards: [
      { title: 'Deal rooms', href: '/vaulthost/deal-room/', blurb: 'Signed-in notes; files on storage', planId: 'vdr-coneshare-starter' },
      { title: 'Reseller', href: '/vaulthost/reseller/', blurb: 'Staff-authorized office; list-price storefront', planId: 'reseller-hosting-starter' },
      { title: 'Partner API', href: '/vaulthost/partner-api/', blurb: 'Reseller HTTP API after staff authorization' },
      { title: 'SKU pages', href: '/vaulthost/plans/', blurb: 'Dedicated landing for every active plan' },
      { title: 'Pricing', href: '/vaulthost/pricing/', blurb: 'Plan-registry SKUs, tax follows buyer country' },
      { title: 'Compare Plans', href: '/vaulthost/compare/', blurb: 'Catalog and shipped desks' },
      { title: 'Add-ons', href: '/vaulthost/addons/', blurb: 'Registry SKUs beside hosting' },
      { title: 'Migration', href: '/vaulthost/migration/', blurb: 'No migration SKU; host then staff conversation' },
      { title: 'Status', href: '/vaulthost/status/', blurb: 'Live probes' },
      { title: 'Knowledge Base', href: '/vaulthost/kb/', blurb: 'Guides for shipped desks' },
      { title: 'VaultHost home', href: '/vaulthost/', blurb: 'Hosting families and cloud desks' },
    ],
  },
  {
    id: 'hours',
    heading: 'Staff hours',
    lead: 'Retainers sell staff hours on a monthly cycle. Remaining hours can appear on the portal ledger. A 24/7 operations floor is not published.',
    cards: [
      { title: 'Retainers', href: '/vaulthost/retainers/', blurb: 'Staff-hour SKUs; portal ledger', planId: 'retainer-support-starter' },
      { title: 'Support Retainer Pro', href: '/vaulthost/retainers/', blurb: 'Monthly staff hours from the plan registry', planId: 'retainer-support-pro' },
      { title: 'DevOps retainer', href: '/vaulthost/retainers/', blurb: 'Hands-on ops hours; staff burn the ledger', planId: 'retainer-devops' },
    ],
  },
];

function planPriceLabel(planId?: string) {
  if (!planId) return null;
  const plan = getPlan(planId);
  if (!plan || plan.is_active === false) return null;
  return `${paiseToRupees(plan.price_monthly_paise)} /mo`;
}

const FAQS = [
  {
    question: 'Does every card sell a live global fleet?',
    answer:
      'No. Hosting SKUs check out from the plan registry and wait for staff fulfillment. Cloud desks store signed-in inventory until an adapter reports runtime. Honesty landings that have no catalog SKU say so on the child page.',
  },
  {
    question: 'Where do list prices come from?',
    answer:
      `Paid cards read monthly paise from the plan registry and show rupees. ${CATALOG_TAX_NOTE} This hub does not invent a price that is missing from the registry.`,
  },
  {
    question: 'Are deal rooms a virtual data room fleet?',
    answer:
      'No. Deal rooms are signed-in notes and email invites. VaultVDR bind needs a configured adapter. Account files sit on storage.',
  },
  {
    question: 'Where do I manage what I bought?',
    answer: 'Sign in to the portal. Services, invoices, deal rooms, retainer hours, and support stay on that account.',
  },
  {
    question: 'What compliance wording do you use?',
    answer:
      'VaultHost uses ISO 27001-aligned controls. Payments use PCI-DSS compliant payment processing via Razorpay.',
  },
];

const ALL_CARDS = GROUPS.flatMap((group) => group.cards);

export default function VaultHostServicesHubPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <JsonLd
        data={buildItemListJsonLd({
          name: 'VaultHost services',
          path: '/vaulthost/services',
          items: ALL_CARDS.map((card) => ({ name: card.title, path: card.href.replace(/\/+$/, '') || '/' })),
        })}
      />
      <PageHeroV4
        eyebrow="Catalog"
        eyebrowIcon="server"
        title={
          <>
            Shipped VaultHost products, grouped.{' '}
            <span className="text-signal">Each card opens the matching landing.</span>
          </>
        }
        description="This index lists compute and hosting, storage and data, developer inventory, network and security, account and partner desks, and staff hours. Copy matches the child landings. Prices, where shown, come from the plan registry. Checkout is INR. Tax follows the buyer billing country. Cloud desks are tenant inventory until an adapter reports runtime."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/pricing/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            See pricing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open the portal
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{GROUPS.length}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Shipped catalog groups</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{ALL_CARDS.length}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Product landings on this hub</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Registry</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Prices from plan ids</div>
            </div>
          </div>
        </div>
      </div>

      {GROUPS.map((group) => (
        <div key={group.id} className="py-12 sm:py-16 border-b border-hairline">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <ScrollReveal>
              <div className="mb-8 sm:mb-10">
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-3">{group.heading}</h2>
                <p className="text-text-secondary-v4 max-w-3xl text-base sm:text-lg">{group.lead}</p>
              </div>
            </ScrollReveal>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.cards.map((card, index) => {
                const price = planPriceLabel(card.planId);
                return (
                  <li key={`${group.id}-${card.title}-${index}`}>
                    <Link href={card.href} className="block h-full">
                      <PanelCard className="v4-panel h-full flex flex-col p-5">
                        <h3 className="text-lg font-semibold text-text-primary-v4">{card.title}</h3>
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary-v4">{card.blurb}</p>
                        {price ? (
                          <p className="mt-3 text-xs text-text-muted-v4">
                            {card.planId} · {price} · {CATALOG_TAX_CARD_NOTE}
                          </p>
                        ) : (
                          <p className="mt-3 text-xs text-text-muted-v4">No separate list price on this card</p>
                        )}
                        <span className="mt-4 inline-flex items-center gap-1 text-sm text-signal">
                          Open landing
                          <ArrowRight className="h-4 w-4" />
                        </span>
                      </PanelCard>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ))}

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              How to start from this catalog
            </h2>
          </ScrollReveal>
          <ol className="max-w-3xl mx-auto mt-10 space-y-3 text-sm sm:text-base text-text-secondary-v4 list-decimal list-inside">
            <li>Open the child landing for the product you need. Read what ships today before you treat a desk as live runtime.</li>
            <li>Checkout a published plan id. {CATALOG_TAX_CARD_NOTE}. Confirm beta scope when the registry marks the SKU as beta.</li>
            <li>Sign in. Hosting credentials arrive after staff delivery. Inventory desks stay on the portal.</li>
            <li>If you need hands-on hours, buy a monthly retainer and open /portal/support with the task.</li>
          </ol>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this index as a live fleet
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-12">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">Limits on this hub</h2>
          <ul className="space-y-2 text-sm text-text-secondary-v4 max-w-3xl">
            <li>This page indexes shipped landings. It does not provision a server or attach a cloud adapter.</li>
            <li>A card without a registry plan id does not invent a SKU or a rupee price.</li>
            <li>Cloud desks are inventory until an adapter reports runtime.</li>
            <li>Deal rooms store signed-in notes. Files sit on account storage.</li>
            <li>Retainers sell staff hours. A 24/7 operations floor is not published.</li>
            <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
            <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
          </ul>
          <p className="mt-6 text-sm text-text-muted-v4">
            Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}
          </p>
          <div className="flex flex-wrap gap-4 mt-6">
            <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
              Pricing <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/compare/" className="inline-flex items-center gap-2 text-sm text-signal">
              Compare plans <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/vaulthost-services-hub-shipped-landings/" className="inline-flex items-center gap-2 text-sm text-signal">
              How this catalog is grouped <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
              Contact sales <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
