import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Headphones,
  IndianRupee,
  KeyRound,
  MapPin,
  Shield,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
  exportCatalogGstLabel,
  indiaCatalogGstLabel,
} from '@/lib/billing/catalogTaxPresentation';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import {
  getActivePlans,
  type BillingCycle,
  type PlanCategory,
} from '@/lib/platform/plan-registry';
import {
  PricingPageClient,
  type PricingFamily,
  type PricingPlanRow,
} from './pricing-client';

const GA_REGIONS = listGaDeployRegions();
const INDIA_GST_LABEL = indiaCatalogGstLabel();
const EXPORT_GST_LABEL = exportCatalogGstLabel();

const FAMILIES: PricingFamily[] = [
  {
    id: 'shared_hosting',
    label: 'Shared hosting',
    href: '/vaulthost/shared/',
    note: 'Shared SKUs are shared-starter, shared-business, and shared-pro. Website, disk, and bandwidth bullets are catalog labels. Checkout creates a hosting order. Staff fulfillment follows until a node adapter is assigned. Certificates, mailboxes, and daily backups are not bundled.',
    categories: ['shared_hosting'],
  },
  {
    id: 'wordpress',
    label: 'WordPress',
    href: '/vaulthost/wordpress/',
    note: 'Managed WordPress is the wordpress-managed registry SKU. Staging, updates, and backup bullets are catalog copy. The service desk shows what fulfillment recorded.',
    categories: ['wordpress'],
  },
  {
    id: 'vps',
    label: 'VPS',
    href: '/vaulthost/vps/',
    note: 'VPS sizes are vps-nano, vps-standard, vps-pro, and vps-elite. Prices, RAM, disk, and bandwidth labels come from the registry. Static IPv4 is listed as an add-on.',
    categories: ['vps'],
  },
  {
    id: 'dedicated',
    label: 'Dedicated',
    href: '/vaulthost/dedicated/',
    note: 'Dedicated Metal is plan id dedicated-metal. Custom RAM, disk, and named chassis builds go through sales. Checkout stores fulfillment labels.',
    categories: ['dedicated'],
  },
  {
    id: 'email_hosting',
    label: 'Email',
    href: '/vaulthost/email/',
    note: 'Email Starter and Email Business are registry SKUs billed as plan prices, not per mailbox. Catalog mailbox counts are labels. Payment creates a hosting service. Mailboxes wait for credential delivery and the stored panel username.',
    categories: ['email_hosting'],
  },
  {
    id: 'reseller',
    label: 'Reseller',
    href: '/vaulthost/reseller/',
    note: 'Reseller Hosting Starter is a registry SKU. Account packs are provisioned with staff until panel automation is live.',
    categories: ['reseller'],
  },
  {
    id: 'backup',
    label: 'Backup',
    href: '/vaulthost/addons/backups/',
    note: 'Daily Backup Retainer is a separate registry SKU. It is billed on its own plan id. Restore requests follow the published backup landing.',
    categories: ['backup'],
  },
  {
    id: 'website_builder',
    label: 'Website builder',
    href: '/vaulthost/website-builder/',
    note: 'Website Builder Starter is a registry SKU. The builder plane is provisioned manually until that desk is generally available.',
    categories: ['website_builder'],
  },
  {
    id: 'retainer',
    label: 'Retainers',
    href: '/contact/?intent=quote&product=retainer',
    note: 'Support and DevOps retainers are monthly registry SKUs for engineering hours. They are capacity products, not a compute fleet.',
    categories: ['retainer'],
  },
  {
    id: 'desks',
    label: 'Cloud desks',
    href: '/vaulthost/services/',
    note: 'Cloud SKUs sell signed-in inventory desks: databases, containers, storage, workers, pages, DNS, KV, queues, analytics, tunnels, AI gateway, CDN policy, WAF policy, marketplace, and onion mapping. Runtime appears when an adapter reports it. Beta SKUs ask for an acknowledgement at checkout.',
    categories: [
      'managed_db',
      'containers',
      'object_storage',
      'edge_compute',
      'pages',
      'dns',
      'kv_store',
      'queues',
      'analytics',
      'tunnels',
      'ai_services',
      'cdn',
      'waf',
      'marketplace',
      'privacy',
    ],
  },
  {
    id: 'domains',
    label: 'Domains',
    href: '/vaulthost/domains/',
    note: 'Domain rows are one-year TLD registration SKUs generated from the registry. This site does not run a live availability search. Fulfillment is staff or the registrar adapter.',
    categories: ['domains'],
  },
];

const CHECKOUT_STEPS = [
  {
    label: '1. Pick a registry plan id',
    detail:
      'Every card on this page is an active plan-registry SKU. Checkout rejects ids that are not in the registry. Custom compute uses plan=custom with vCPU, RAM, and storage query values.',
  },
  {
    label: '2. Open checkout',
    detail:
      'Checkout collects billing cycle, billing country, optional GSTIN, and, for compute SKUs, domain, hostname, OS label, panel, SSH public key, and an India GA location id. Those host fields are fulfillment labels.',
  },
  {
    label: '3. Pay in INR plus GST',
    detail: `List prices on this page are INR. ${INDIA_GST_LABEL} is applied on the India billing profile. ${EXPORT_GST_LABEL} applies to non-India buyers. Missing billing country uses the checkout default IN. PCI-DSS compliant payment processing is via Razorpay. UPI and bank transfer stay available when checkout shows them.`,
  },
  {
    label: '4. Wait for fulfillment',
    detail:
      'An unpaid order does not create a reachable service. After the order is claimed, a hosting_services row is written. Default fulfillment is staff-managed until a node adapter is assigned. Staff deliver credentials. The portal then shows what was recorded.',
  },
];

function publicFeatures(features: string[]): string[] {
  return features.filter((feature) => !/ddos/i.test(feature));
}

function catalogPlans(): PricingPlanRow[] {
  const categories = new Set(FAMILIES.flatMap((family) => family.categories));
  return getActivePlans()
    .filter((plan) => categories.has(plan.category) && plan.price_monthly_paise > 0)
    .map((plan) => ({
      id: plan.id,
      name: plan.name,
      category: plan.category,
      maturity: plan.maturity ?? 'ga',
      short_description: plan.short_description,
      features: publicFeatures(plan.features),
      price_monthly_paise: plan.price_monthly_paise,
      price_annual_paise: plan.price_annual_paise,
      is_popular: Boolean(plan.is_popular),
      available_billing_cycles: (plan.available_billing_cycles ?? ['monthly', 'annual']) as BillingCycle[],
    }));
}

export default function PricingPage({
  searchParams,
}: {
  searchParams?: { category?: string };
}) {
  const plans = catalogPlans();
  const hostingCount = plans.filter((plan) =>
    (['shared_hosting', 'wordpress', 'vps', 'dedicated'] as PlanCategory[]).includes(plan.category)
  ).length;

  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost pricing"
        eyebrowIcon="server"
        title={
          <>
            Registry SKUs.{' '}
            <span className="text-signal">INR invoices, local engineering support.</span>
          </>
        }
        description="VaultHost is premium India-first hosting and cloud desks. This catalog lists plan-registry prices in INR. Tax at checkout follows the buyer billing country. Lead reasons are data sovereignty, INR plus GST billing, and local engineering support. After payment, staff fulfill the order until a node adapter is assigned."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open checkout <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/?intent=quote&product=pricing"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Ask sales to size a plan
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {plans.length} SKU
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Active paid plans in this catalog</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {hostingCount}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Shared, WordPress, VPS, dedicated</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {GA_REGIONS.length} GA
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">India self-serve checkout ids</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-10">
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
                What this price catalog is for
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Buyers use this page to match a published SKU to a checkout link. Product landings
                describe what each desk ships after payment.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <IndianRupee className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">INR plus GST</h3>
              <p className="text-text-secondary-v4">
                Prices are stored as paise in the plan registry and shown here in rupees. {CATALOG_TAX_NOTE}{' '}
                An Indian GSTIN is optional for B2B invoices.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Shield className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Data sovereignty</h3>
              <p className="text-text-secondary-v4">
                VaultHost is operated for India-first billing and account control. Self-serve hosting
                checkout ids are Pune, Mumbai, and Delhi NCR. Those ids are fulfillment labels stored
                on the order.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Headphones className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
              <p className="text-text-secondary-v4">
                After a service exists, keep the service id and open Portal Support,{' '}
                {CONTACT.email.support}, or {CONTACT.phone.primary}. Sales for a size outside the
                catalog is {CONTACT.email.sales}.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <MapPin className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">India GA checkout ids</h3>
              <p className="text-text-secondary-v4">
                {GA_REGIONS.map((region) => region.label).join(', ')}. Dubai is advisory. Singapore,
                Eindhoven, and Chicago are quote-only. Location notes live on the data-centers
                landing.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <KeyRound className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Staff until an adapter is live</h3>
              <p className="text-text-secondary-v4">
                Default fulfillment mode is manual. Auto mode still needs a healthy infrastructure
                node. Until that adapter is assigned, staff provision the service and deliver
                credentials.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Premium catalog</h3>
              <p className="text-text-secondary-v4">
                VaultHost is premium India-first infrastructure. Orders are non-refundable once
                placed. Ask sales before purchase if you need help sizing. ISO 27001-aligned is the
                compliance phrase used on this site.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-20 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Catalog plans from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-10">
              Family tabs list active paid SKUs. Portal links such as category=backup open the matching
              family. Prices come from the plan registry.
            </p>
          </ScrollReveal>
          <PricingPageClient
            plans={plans}
            families={FAMILIES}
            initialCategory={searchParams?.category}
          />
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What checkout does
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Pricing cards open the same checkout used by the product landings. Payment, claim, and
              fulfillment are separate steps.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {CHECKOUT_STEPS.map((item) => (
              <PanelCard key={item.label} className="v4-panel p-6">
                <h4 className="text-lg font-medium text-text-primary-v4 mb-2">{item.label}</h4>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">India GA locations</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                    <span className="block text-xs text-text-muted-v4 mt-0.5">{region.description}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/vaulthost/data-centers/"
                className="text-sm text-signal inline-flex items-center gap-1 mt-4"
              >
                Location landing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Billing cycles on catalog SKUs</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>Most registry SKUs sell monthly and annual. Annual cards show the registry monthly equivalent.</li>
                <li>Domain SKUs sell a one-year registration. The card shows the annual registry price.</li>
                <li>Retainer SKUs sell a monthly cycle. Hours are catalog copy on those rows. A first-response clock is not published.</li>
                <li>Custom compute checkout accepts the calculator values. The monthly estimate uses the published rupee formula on this page.</li>
                <li>Checkout may still show extra cycle controls. The cycle that the create-order API accepts for a registry SKU is the cycle on that plan.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-20 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <div>
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                Next steps
              </h2>
              <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                <li>Pick a family tab and a registry plan id. Confirm the list price and GST note.</li>
                <li>Open checkout with that plan id and a published cycle.</li>
                <li>Pay in INR plus GST. Keep the order id until the service row appears.</li>
                <li>Open the portal service desk. Wait for staff or the adapter to deliver credentials.</li>
                <li>Ask sales if you need a size outside the catalog or a quote-only city.</li>
              </ol>
              <p className="mt-6 text-sm text-text-muted-v4">
                Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                {CONTACT.phone.secondary}
              </p>
              <p className="mt-2 text-sm text-text-muted-v4">
                Sales: {CONTACT.email.sales} · {CONTACT.whatsapp.url}
              </p>
              <div className="flex flex-wrap gap-4 mt-6">
                <Link href="/vaulthost/compare/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Compare published plans <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/vps/" className="inline-flex items-center gap-2 text-sm text-signal">
                  VPS catalog <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Contact sales <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>This page lists registry SKUs and list prices. Product landings describe live desks after fulfillment.</li>
                <li>Cloud desk SKUs sell account inventory. A live global CDN, WAF fleet, Workers isolate fleet, Pages CDN, edge KV, tunnel network, queue broker, or k3s cluster is outside this catalog claim.</li>
                <li>There is no catalog DDoS SKU on these plans. Incidents go to Portal Support with the service id.</li>
                <li>Bandwidth figures on hosting cards are registry labels. A zero-egress product is not sold here.</li>
                <li>Custom compute is a checkout path with a published rupee formula. Named CPU generation, DIMM type, and port speed are quote items.</li>
                <li>Website, disk, mailbox, and bandwidth figures on hosting cards are registry labels. Daily backups are a separate SKU. Fulfillment still follows staff or the adapter.</li>
                <li>No self-serve checkout for Dubai, Singapore, Eindhoven, or Chicago.</li>
                <li>PCI-DSS compliant payment processing is via Razorpay. A facility certification is not claimed.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>
    </div>
  );
}
