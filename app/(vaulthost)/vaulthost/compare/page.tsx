import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Building2,
  Database,
  Headphones,
  IndianRupee,
  Lock,
  Server,
  Shield,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { getClaim, renderClaimValue } from '@/lib/claims';
import {
  CATALOG_TAX_STAT_LABEL,
  exportCatalogGstLabel,
  indiaCatalogGstLabel,
} from '@/lib/billing/catalogTaxPresentation';
import { DEPLOY_REGIONS } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import {
  getActivePlans,
  getPlan,
  paiseToRupees,
  type PlanCategory,
  type PlanDefinition,
} from '@/lib/platform/plan-registry';
import CompareClient, { type ComparePlanRow } from './compare-client';

const HOSTING_CATEGORIES: PlanCategory[] = [
  'shared_hosting',
  'wordpress',
  'vps',
  'dedicated',
  'email_hosting',
];

const FAMILY_LABEL: Record<string, string> = {
  shared_hosting: 'Shared hosting',
  wordpress: 'WordPress',
  vps: 'VPS',
  dedicated: 'Dedicated',
  email_hosting: 'Email',
};

const GA_REGIONS = DEPLOY_REGIONS.filter((region) => region.status === 'ga');
const OFFICES = listOffices();
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');

function publicFeatures(features: string[]): string[] {
  return features.filter((feature) => !/ddos/i.test(feature));
}

function cheapestActive(category: PlanCategory): PlanDefinition | undefined {
  const plans = getActivePlans(category);
  if (plans.length === 0) return undefined;
  return plans.reduce((lowest, plan) =>
    plan.price_monthly_paise < lowest.price_monthly_paise ? plan : lowest
  );
}

function hostingRows(): ComparePlanRow[] {
  return HOSTING_CATEGORIES.flatMap((category) =>
    getActivePlans(category)
      .slice()
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((plan) => ({
        id: plan.id,
        name: plan.name,
        family: FAMILY_LABEL[plan.category] ?? plan.category,
        short_description: plan.short_description,
        price_monthly_paise: plan.price_monthly_paise,
        price_annual_paise: plan.price_annual_paise,
        features: publicFeatures(plan.features),
        is_popular: Boolean(plan.is_popular),
      }))
  );
}

const FAMILY_CARDS: Array<{
  category: PlanCategory;
  href: string;
  title: string;
  runtime: string;
}> = [
  {
    category: 'shared_hosting',
    href: '/vaulthost/shared/',
    title: 'Shared hosting',
    runtime: 'Shared SKUs shared-starter, shared-business, and shared-pro. Catalog labels. Staff deliver credentials. Certificates, mail, and daily backups are separate.',
  },
  {
    category: 'wordpress',
    href: '/vaulthost/wordpress/',
    title: 'Managed WordPress',
    runtime: 'WordPress SKU wordpress-managed. Catalog bullets are labels. Staff deliver credentials, then the portal can install WordPress.',
  },
  {
    category: 'vps',
    href: '/vaulthost/vps/',
    title: 'VPS compute',
    runtime: 'KVM catalog plans. Static IPv4 is an add-on. Staff or adapter deliver access.',
  },
  {
    category: 'dedicated',
    href: '/vaulthost/dedicated/',
    title: 'Dedicated metal',
    runtime: 'Dedicated Metal catalog SKU. INR+GST checkout. Staff fulfill until a node adapter is assigned.',
  },
  {
    category: 'email_hosting',
    href: '/vaulthost/email/',
    title: 'Business email',
    runtime: 'Email Starter and Email Business are registry SKUs billed in INR. Mailboxes wait for credential delivery. DNS records stay with the domain owner.',
  },
];

const DESK_ROWS: Array<{
  name: string;
  planId: string;
  href: string;
  ships: string;
}> = [
  {
    name: 'Object storage',
    planId: 'storage-starter',
    href: '/vaulthost/storage/',
    ships: 'Account file store on this deployment. Region names are inventory labels.',
  },
  {
    name: 'Managed databases',
    planId: 'db-starter',
    href: '/vaulthost/managed-databases/',
    ships: 'PostgreSQL 17 or MySQL 8 inventory. Connection fields appear after a host is recorded.',
  },
  {
    name: 'Workers',
    planId: 'workers-starter',
    href: '/vaulthost/workers/',
    ships: 'Worker inventory. Runtime is reported on the desk when an adapter answers.',
  },
  {
    name: 'Pages',
    planId: 'pages-starter',
    href: '/vaulthost/pages/',
    ships: 'Pages project inventory with a stored git remote. A global CDN deploy is unpublished.',
  },
  {
    name: 'Queues',
    planId: 'queues-starter',
    href: '/vaulthost/queues/',
    ships: 'Queue inventory. Broker status is shown on the desk. A live broker fleet is unpublished.',
  },
  {
    name: 'KV',
    planId: 'kv-starter',
    href: '/vaulthost/kv/',
    ships: 'Account key-value namespace for application config. This is not edge KV.',
  },
  {
    name: 'Tunnels',
    planId: 'tunnel-starter',
    href: '/vaulthost/tunnel/',
    ships: 'Named tunnel inventory and a hashed token. Traffic moves after the connector registers.',
  },
  {
    name: 'CDN policy',
    planId: 'cdn-starter',
    href: '/vaulthost/cdn/',
    ships: 'Cache policy console. Edge push stays manual until a live adapter is attached.',
  },
  {
    name: 'WAF policy',
    planId: 'waf-starter',
    href: '/vaulthost/waf/',
    ships: 'WAF policy inventory for the signed-in account. Blocking depends on a live adapter.',
  },
  {
    name: 'DNS zones',
    planId: 'dns-starter',
    href: '/vaulthost/dns/',
    ships: 'Zone and record inventory. Public resolution follows registrar delegation and the DNS backend.',
  },
  {
    name: 'Containers',
    planId: 'containers-starter',
    href: '/vaulthost/containers/',
    ships: 'Namespace inventory for the account. A counted cluster fleet is unpublished here.',
  },
  {
    name: 'AI Gateway',
    planId: 'ai-gateway-starter',
    href: '/vaulthost/ai-gateway/',
    ships: 'Paid keys and completions on this deployment after a successful gateway probe.',
  },
];

const FAQS = [
  {
    question: 'How is VaultHost positioned against a foreign hyperscaler?',
    answer:
      'VaultHost is a premium India-first platform. The public case is data kept on this deployment, INR invoices with the correct GST profile, and local engineering support. This landing does not publish a competitor price sheet or a percentage undercut.',
  },
  {
    question: 'Where do the rupee figures come from?',
    answer:
      'Every list price on this page is read from the plan registry in paise and converted for display. Checkout uses the same catalog. A number that is absent from the registry is not a VaultHost price.',
  },
  {
    question: 'Which cities can I pick at hosting checkout?',
    answer: `Self-serve hosting checkout accepts ${GA_REGIONS.map((region) => region.label).join(', ')}. The chosen id is stored as the order server location. Office cities in the locations registry are meeting corridors. Storage and database city names are inventory labels.`,
  },
  {
    question: 'Does buying Workers, CDN, or KV put my site on a global edge fleet?',
    answer:
      'Those SKUs sell signed-in inventory desks. Runtime, cache hits, and adapter status appear on the desk when configured. A counted PoP fleet, live global CDN, edge KV, and isolate fabric are unpublished on this site.',
  },
  {
    question: 'Are orders refundable?',
    answer:
      'VaultHost orders are non-refundable once placed. Ask sales before purchase if you need a custom scope. Exceptional staff adjustments are internal and are not a published customer entitlement.',
  },
];

export default function ComparePage() {
  const plans = hostingRows();
  const aiStarter = getPlan('ai-gateway-starter') ?? cheapestActive('ai_services');

  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost compare"
        eyebrowIcon="server"
        title={
          <>
            Compare published plans.{' '}
            <span className="text-signal">Match them to what ships.</span>
          </>
        }
        description="VaultHost is premium India-first hosting and cloud desks. This landing compares catalog SKUs, INR plus GST billing, local engineering support, and the line between signed-in inventory and live runtime. It is a product map for buyers, not a competitor price table."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/pricing/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open the price catalog <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/checkout/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Hosting checkout
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">
                {CATALOG_TAX_STAT_LABEL}
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {GA_REGIONS.length} GA
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">India hosting checkout ids</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {EDGE_CLAIM ? renderClaimValue('edge_locations') : 'Unpublished'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">
                {EDGE_CLAIM ? `${EDGE_CLAIM.label} · ${EDGE_CLAIM.status}` : 'Edge footprint'}
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {UPTIME_CLAIM ? renderClaimValue('uptime_sla') : 'Unpublished'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">
                {UPTIME_CLAIM
                  ? `${UPTIME_CLAIM.label} · ${UPTIME_CLAIM.status}`
                  : 'Availability claim'}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12">
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
                Why teams evaluate VaultHost
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto">
                Lead with residency, rupee billing, and engineers who answer on India support
                lines. The catalog is premium. Budget-host comparisons are out of scope.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full p-6">
                <Lock className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Data sovereignty</h3>
                <p className="text-text-secondary-v4 text-sm leading-relaxed">
                  Account records, hosting orders, and desk inventory live on this deployment.
                  Export-of-services billing still settles in INR. A second merchant of record
                  for foreign VAT is unpublished.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.05}>
              <PanelCard className="v4-panel h-full p-6">
                <IndianRupee className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">INR plus GST</h3>
                <p className="text-text-secondary-v4 text-sm leading-relaxed">
                  List prices are registry paise converted to rupees. India B2C and B2B use{' '}
                  {indiaCatalogGstLabel()}. Export services use {exportCatalogGstLabel()}.
                  Missing billing country uses the checkout default IN. Settlement stays INR.
                  PCI-DSS compliant payment processing is via Razorpay.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full p-6">
                <Headphones className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
                <p className="text-text-secondary-v4 text-sm leading-relaxed">
                  Support is {CONTACT.email.support}, {CONTACT.phone.primary}, and{' '}
                  {CONTACT.phone.secondary}. Portal tickets keep a service id. A paid foreign
                  support plan is not how this platform is sold.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.15}>
              <PanelCard className="v4-panel h-full p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Honest runtime</h3>
                <p className="text-text-secondary-v4 text-sm leading-relaxed">
                  Hosting SKUs become a service after payment and fulfillment. Cloud desks keep
                  tenant inventory and report adapter status. ISO 27001-aligned is the compliance
                  phrase used here.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Hosting families you can order
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Starting prices are the lowest active monthly SKU in that family. Tax at checkout
              follows the buyer billing country. Default fulfillment is staff-managed until a node adapter
              is live.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FAMILY_CARDS.map((family) => {
              const starter = cheapestActive(family.category);
              return (
                <PanelCard key={family.category} className="v4-panel p-6 h-full flex flex-col">
                  <Server className="w-8 h-8 text-signal mb-4" />
                  <h3 className="text-lg font-medium text-text-primary-v4">{family.title}</h3>
                  <p className="text-sm text-text-secondary-v4 mt-2 flex-grow">{family.runtime}</p>
                  {starter ? (
                    <p className="text-sm text-text-primary-v4 mt-4">
                      From {paiseToRupees(starter.price_monthly_paise)}/mo · {starter.name}
                    </p>
                  ) : (
                    <p className="text-sm text-text-muted-v4 mt-4">No active SKU in this family.</p>
                  )}
                  <Link href={family.href} className="text-sm text-signal inline-flex items-center gap-1 mt-3">
                    Family landing <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </PanelCard>
              );
            })}
          </div>
        </div>
      </div>

      <CompareClient plans={plans} />

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Cloud desks: inventory versus live runtime
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Paid starters below are registry SKUs. Buying one opens a signed-in desk.
              Live runtime appears only when the configured adapter answers.
            </p>
          </ScrollReveal>
          <div className="overflow-x-auto rounded-2xl border border-hairline">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-hairline bg-ink-surface-2 text-text-muted-v4 text-xs uppercase tracking-wider">
                  <th className="p-4">Desk</th>
                  <th className="p-4">Starter from registry</th>
                  <th className="p-4">What ships today</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {DESK_ROWS.map((row) => {
                  const plan =
                    getPlan(row.planId) ?? (row.planId === 'ai-gateway-starter' ? aiStarter : undefined);
                  return (
                    <tr key={row.name} className="bg-ink/40">
                      <td className="p-4 font-medium text-text-primary-v4">
                        <Link href={row.href} className="hover:text-signal">
                          {row.name}
                        </Link>
                      </td>
                      <td className="p-4 text-text-secondary-v4">
                        {plan && plan.is_active !== false
                          ? `${plan.name} · ${paiseToRupees(plan.price_monthly_paise)}/mo`
                          : 'See pricing catalog'}
                      </td>
                      <td className="p-4 text-text-secondary-v4">{row.ships}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Location, offices, and inventory labels
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Three registries stay separate. Mixing them invents a facility map.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <PanelCard className="v4-panel p-6">
              <Server className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Hosting checkout</h3>
              <p className="text-text-secondary-v4 text-sm">
                Self-serve ids: {GA_REGIONS.map((region) => region.id).join(', ')}. Dubai is
                advisory. Singapore, Eindhoven, and Chicago are quote-only roadmap ids.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Building2 className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Office registry</h3>
              <p className="text-text-secondary-v4 text-sm">
                {OFFICES.map((office) => office.city).join(', ')}. Meetings are by appointment
                on the canonical India support lines. Singapore is advisory coverage.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Database className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Desk inventory labels</h3>
              <p className="text-text-secondary-v4 text-sm">
                Storage and managed-database desks store city names as labels on the account.
                Those labels do not expand the hosting checkout set.
              </p>
            </PanelCard>
          </div>
          <div className="mt-8 text-center">
            <Link href="/vaulthost/data-centers/" className="text-sm text-signal inline-flex items-center gap-1">
              Location landing <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <div>
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                How to choose
              </h2>
              <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                <li>Pick a hosting family if you need a website, mailbox, VPS, or dedicated host.</li>
                <li>Pick a cloud desk SKU if you need account inventory for storage, DNS, workers, or keys.</li>
                <li>Read the desk landing before you treat a SKU as live global runtime.</li>
                <li>At checkout, choose Pune, Mumbai, or Delhi NCR. Billing country sets the GST profile.</li>
                <li>After payment, keep the service id. Staff or the adapter deliver credentials.</li>
                <li>Ask sales for Dubai, EU, US, reseller, or dedicated scope that is quote-only.</li>
              </ol>
              <p className="mt-6 text-sm text-text-muted-v4">
                Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
              </p>
            </div>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>No competitor price table and no percentage undercut of a foreign catalog.</li>
                <li>No published metro ping, looking glass, or facility tier rating.</li>
                <li>No counted global PoP fleet, anycast map, or live edge location list.</li>
                <li>No catalog DDoS SKU, scrubbing network, or published mitigation time.</li>
                <li>No live global CDN, WAF blocking fleet, Workers isolates, Pages CDN, edge KV, or queue broker claimed as shipped runtime.</li>
                <li>Website builder and reseller packs stay manually provisioned until those planes are GA.</li>
                <li>
                  {EDGE_CLAIM
                    ? EDGE_CLAIM.description
                    : 'A global PoP count is unpublished until a counted inventory exists.'}
                </li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-10">
            Buyer questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {FAQS.map((faq) => (
              <PanelCard key={faq.question} className="v4-panel p-6">
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">{faq.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{faq.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="v4-display text-3xl sm:text-4xl text-text-primary-v4 mb-4">
            Order from the catalog
          </h2>
          <p className="text-text-secondary-v4 max-w-2xl mx-auto mb-8">
            Prices stay on the plan registry. GST follows the tax profile. Orders are
            non-refundable once placed. Migration scope is confirmed on the migration landing
            and by sales.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link
              href="/vaulthost/pricing/"
              className="v4-btn-primary inline-flex items-center justify-center rounded-btn px-8 py-3.5 text-base font-semibold"
            >
              View INR pricing <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
            <Link
              href="/vaulthost/migration/"
              className="v4-btn-secondary inline-flex items-center justify-center rounded-btn px-8 py-3.5 text-base font-semibold"
            >
              Assisted migration
            </Link>
            <Link
              href="/contact/"
              className="v4-btn-secondary inline-flex items-center justify-center rounded-btn px-8 py-3.5 text-base font-semibold"
            >
              Talk to sales
            </Link>
          </div>
          <p className="mt-6 text-sm text-text-muted-v4">
            {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}
          </p>
        </div>
      </div>
    </div>
  );
}
