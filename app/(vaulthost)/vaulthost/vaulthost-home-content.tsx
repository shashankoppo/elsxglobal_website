import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Cloud,
  Globe,
  Headphones,
  IndianRupee,
  KeyRound,
  Layers,
  MapPin,
  Server,
  Shield,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
  exportCatalogGstLabel,
  indiaCatalogGstLabel,
} from '@/lib/billing/catalogTaxPresentation';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import {
  getActivePlans,
  getPlan,
  paiseToRupees,
  type PlanCategory,
  type PlanDefinition,
} from '@/lib/platform/plan-registry';

const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const INDIA_GST_LABEL = indiaCatalogGstLabel();
const EXPORT_GST_LABEL = exportCatalogGstLabel();
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');
const VPS_PLANS = getActivePlans('vps')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const ENTRY_VPS = VPS_PLANS[0];

function publicFeatures(features: string[]): string[] {
  return features.filter((feature) => !/ddos/i.test(feature));
}

function cheapestActive(category: PlanCategory): PlanDefinition | undefined {
  const plans = getActivePlans(category).filter((plan) => plan.price_monthly_paise > 0);
  if (plans.length === 0) return undefined;
  return plans.reduce((lowest, plan) =>
    plan.price_monthly_paise < lowest.price_monthly_paise ? plan : lowest
  );
}

const HOSTING_FAMILIES: Array<{
  category: PlanCategory;
  href: string;
  title: string;
  runtime: string;
}> = [
  {
    category: 'shared_hosting',
    href: '/vaulthost/shared/',
    title: 'Shared hosting',
    runtime:
      'Paid website SKUs from the registry. Checkout creates a hosting order. Credentials arrive after staff or the panel records them.',
  },
  {
    category: 'wordpress',
    href: '/vaulthost/wordpress/',
    title: 'Managed WordPress',
    runtime:
      'WordPress SKU wordpress-managed. Staging, updates, and backup bullets are catalog copy. The service desk shows what fulfillment recorded.',
  },
  {
    category: 'vps',
    href: '/vaulthost/vps/',
    title: 'VPS compute',
    runtime:
      'Catalog sizes vps-nano, vps-standard, vps-pro, and vps-elite. INR plus GST checkout. Staff deliver credentials until a node adapter is assigned.',
  },
  {
    category: 'dedicated',
    href: '/vaulthost/dedicated/',
    title: 'Dedicated metal',
    runtime:
      'Dedicated Metal is plan id dedicated-metal. Custom RAM, disk, and named chassis builds go through sales.',
  },
  {
    category: 'email_hosting',
    href: '/vaulthost/email/',
    title: 'Business email',
    runtime:
      'Email Starter and Email Business are registry SKUs billed as plan prices. Mailbox counts are catalog copy. Payment creates a hosting service. Mailboxes wait for credential delivery.',
  },
  {
    category: 'reseller',
    href: '/vaulthost/reseller/',
    title: 'Reseller',
    runtime:
      'Reseller Hosting Starter is a registry SKU. Account packs are provisioned with staff until panel automation is live.',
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
    ships: 'Account file store on this deployment. Region names are inventory labels. Object cap is published on the storage landing.',
  },
  {
    name: 'Managed databases',
    planId: 'db-starter',
    href: '/vaulthost/managed-databases/',
    ships: 'PostgreSQL 17 or MySQL 8 inventory. Connection fields appear after a host is recorded. The query runner stays unattached until a PostgreSQL host and credentials are recorded.',
  },
  {
    name: 'Workers',
    planId: 'workers-starter',
    href: '/vaulthost/workers/',
    ships: 'Worker name, route, and source inventory. Runtime is reported on the desk when an adapter answers. Latency and cold-start time are unpublished.',
  },
  {
    name: 'Pages',
    planId: 'pages-starter',
    href: '/vaulthost/pages/',
    ships: 'Pages project inventory with a stored git remote. Creating a project does not publish a CDN preview URL.',
  },
  {
    name: 'Queues',
    planId: 'queues-starter',
    href: '/vaulthost/queues/',
    ships: 'Queue inventory on the account. Publish and consume stay closed until a broker is attached. A live broker fleet is unpublished.',
  },
  {
    name: 'KV',
    planId: 'kv-starter',
    href: '/vaulthost/kv/',
    ships: 'Account key-value rows for application config. This is not edge KV. Read time is unpublished.',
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
    ships: 'Cache policy console. A live global CDN and PoP map are unpublished. Edge push stays manual until an adapter is attached.',
  },
  {
    name: 'WAF policy',
    planId: 'waf-starter',
    href: '/vaulthost/waf/',
    ships: 'WAF policy inventory for the signed-in account. Live blocking depends on a configured adapter.',
  },
  {
    name: 'DNS zones',
    planId: 'dns-starter',
    href: '/vaulthost/dns/',
    ships: 'Zone and record inventory. Public resolution follows registrar nameserver delegation and the DNS backend.',
  },
  {
    name: 'Containers',
    planId: 'containers-starter',
    href: '/vaulthost/containers/',
    ships: 'Namespace and workload inventory. A counted orchestrator fleet is unpublished on this site.',
  },
  {
    name: 'AI Gateway',
    planId: 'ai-gateway-starter',
    href: '/vaulthost/ai-gateway/',
    ships: 'Paid keys and completions on this deployment after a successful gateway probe. A savings percentage is unpublished.',
  },
];

const CHECKOUT_STEPS = [
  {
    label: '1. Pick a registry plan id',
    detail:
      'Checkout accepts ids from the plan registry. Hosting families, cloud-desk SKUs, domains, backup, retainers, and website-builder-starter live on the pricing catalog. Custom compute uses plan=custom with vCPU, RAM, and storage query values.',
  },
  {
    label: '2. Record checkout fields',
    detail:
      'Checkout collects billing cycle, billing country, optional GSTIN, and, for compute SKUs, domain, hostname, OS label, panel, SSH public key, and an India GA location id. Those host fields are fulfillment labels. They do not boot a live image by themselves.',
  },
  {
    label: '3. Pay in INR plus GST',
    detail: `List prices on this page are INR. ${INDIA_GST_LABEL} is applied on the India billing profile. ${EXPORT_GST_LABEL} applies to non-India buyers. Missing billing country uses the checkout default IN. PCI-DSS compliant payment processing is via Razorpay. An unpaid order does not create a reachable service.`,
  },
  {
    label: '4. Wait for staff fulfillment',
    detail:
      'After the order is claimed, a hosting_services row is written. Default fulfillment is staff-managed until a node adapter is assigned. Staff deliver credentials. The portal then shows what was recorded.',
  },
];

const PORTAL_DESKS = [
  {
    title: 'Hosting services',
    detail:
      'Portal Dashboard and Services list the paid order. The service page shows plan, hostname, status, billing cycle, location, OS label, and fulfillment mode. Credentials, SSH, and the browser console appear after they are saved. firewallLive stays false on the current service desk.',
    href: '/portal/service/',
  },
  {
    title: 'Cloud inventory',
    detail:
      'Signed-in cloud desks keep tenant inventory for storage, databases, workers, pages, queues, KV, tunnels, DNS, CDN policy, WAF policy, containers, and AI keys. Runtime, adapter health, and live blocking appear on the desk when configured.',
    href: '/portal/cloud/',
  },
  {
    title: 'Billing and invoices',
    detail:
      'Invoices settle in INR. GST follows the billing-country tax profile. Credit notes, when issued after an exceptional refund, stay on the billing desk. Keep the order id until the service row appears.',
    href: '/portal/billing/',
  },
  {
    title: 'Support tickets',
    detail: `Incidents and credential follow-up go to Portal Support with the service id, ${CONTACT.email.support}, or ${CONTACT.phone.primary}. A measured customer-network ping is unpublished on this home page.`,
    href: '/portal/support/',
  },
];

const FAQS = [
  {
    question: 'What can I buy on VaultHost today?',
    answer:
      'Self-serve checkout sells active plan-registry SKUs: shared hosting, WordPress, VPS, Dedicated Metal, email, reseller, backup, website builder, retainers, cloud-desk plans, and catalog domain registrations. Product landings describe what each family ships after payment.',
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
    question: 'Does buying Workers, CDN, or KV put my site on a global fleet?',
    answer:
      'Those SKUs sell signed-in inventory desks. Runtime, cache hits, and adapter status appear on the desk when configured. A counted PoP fleet, live global CDN, edge KV, and isolate fabric are unpublished on this site.',
  },
  {
    question: 'Is there a published uptime or edge footprint on this page?',
    answer:
      UPTIME_CLAIM && EDGE_CLAIM
        ? `${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. ${EDGE_CLAIM.label} is ${renderClaimValue('edge_locations')} with status ${EDGE_CLAIM.status}. Those figures are control-plane claims, not a metro ping SLA or a counted PoP map.`
        : 'Availability and edge-footprint figures stay in the claims registry. This landing does not invent a PoP count, a cold-start time, or a customer-network SLA.',
  },
  {
    question: 'How do I get help before or after I pay?',
    answer: `Sales for a size outside the catalog is ${CONTACT.email.sales}. Support is ${CONTACT.email.support}, ${CONTACT.phone.primary}, or ${CONTACT.phone.secondary}. WhatsApp is ${CONTACT.whatsapp.url}. Office visits are by appointment through the locations registry.`,
  },
];

export default function VaultHostHomeContent() {
  const dedicated = getPlan('dedicated-metal');
  const wordpress = getPlan('wordpress-managed');
  const backup = getPlan('backup-daily');
  const paidCatalogCount = getActivePlans().filter((plan) => plan.price_monthly_paise > 0).length;

  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost"
        eyebrowIcon="server"
        title={
          <>
            Data stays on this platform.{' '}
            <span className="text-signal">INR invoices. Local engineering support.</span>
          </>
        }
        description="VaultHost is premium India-first hosting and signed-in cloud desks. Lead reasons are data sovereignty, INR plus GST billing, and local engineering support. You buy a registry SKU, pay in INR, then staff fulfill the order until a node adapter is assigned. Cloud desks store account inventory and report adapter status honestly."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={
              ENTRY_VPS
                ? `/vaulthost/checkout/?plan=${ENTRY_VPS.id}&billing=monthly`
                : '/vaulthost/pricing/'
            }
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open a published plan <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/pricing/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            See the price catalog
          </Link>
          <Link
            href="/contact/?intent=quote&product=vaulthost"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn border border-hairline bg-ink-surface text-sm text-text-secondary-v4 hover:text-signal transition-colors"
          >
            Ask sales to size a plan
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 text-center">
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
                  : 'Platform uptime claim'}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                Why teams buy VaultHost
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                This home page is a product map. It lists what you can order, what the signed-in
                desks keep, and how fulfillment works after payment.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Data sovereignty</h3>
                <p className="text-text-secondary-v4">
                  VaultHost is operated for India-first account control. Self-serve hosting checkout
                  ids are Pune, Mumbai, and Delhi NCR. Those ids are fulfillment labels stored on the
                  order. Office cities are meeting corridors in the locations registry.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <IndianRupee className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">INR plus GST</h3>
                <p className="text-text-secondary-v4">
                  Prices are stored as paise in the plan registry and shown here in rupees. {CATALOG_TAX_NOTE}{' '}
                  An Indian GSTIN is optional for B2B invoices. PCI-DSS compliant payment processing is via Razorpay.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Headphones className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
                <p className="text-text-secondary-v4">
                  After a service exists, keep the service id and open Portal Support,{' '}
                  {CONTACT.email.support}, or {CONTACT.phone.primary}. Sales for a size outside the
                  catalog is {CONTACT.email.sales}.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <MapPin className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">India GA checkout ids</h3>
                <p className="text-text-secondary-v4">
                  {GA_REGIONS.map((region) => `${region.id} (${region.label})`).join(', ')}. Dubai is
                  advisory. Singapore, Eindhoven, and Chicago are quote-only. Location notes live on
                  the data-centers landing.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Staff until an adapter is live</h3>
                <p className="text-text-secondary-v4">
                  Default fulfillment mode is manual. Auto mode still needs a healthy infrastructure
                  node. Until that adapter is assigned, staff provision the service and deliver
                  credentials. The portal marks that path as Manual / staff delivery.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Premium catalog</h3>
                <p className="text-text-secondary-v4">
                  VaultHost is premium India-first infrastructure. This home page publishes registry
                  list prices and shipped desk behavior. ISO 27001-aligned is the compliance phrase
                  used on this site. Orders are non-refundable once placed.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div id="products" className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Hosting families you can order
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Entry list prices come from the plan registry. {CATALOG_TAX_CARD_NOTE}. Family
              landings describe fulfillment. The pricing catalog lists every active paid SKU
              {paidCatalogCount > 0 ? ` (${paidCatalogCount} paid plans in this environment)` : ''}.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {HOSTING_FAMILIES.map((family) => {
              const entry = cheapestActive(family.category);
              return (
                <Link key={family.category} href={family.href} className="group block h-full">
                  <PanelCard className="v4-panel h-full flex flex-col p-6 group-hover:border-signal/40 transition-colors">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <h3 className="text-xl font-medium text-text-primary-v4 group-hover:text-signal">
                        {family.title}
                      </h3>
                      <span className="text-sm font-mono text-signal shrink-0">
                        {entry ? `${paiseToRupees(entry.price_monthly_paise)}/mo` : 'Catalog'}
                      </span>
                    </div>
                    <p className="text-sm text-text-secondary-v4 leading-relaxed flex-1">{family.runtime}</p>
                    {entry ? (
                      <p className="mt-3 text-xs text-text-muted-v4 font-mono">
                        entry plan {entry.id} · {CATALOG_TAX_CARD_NOTE}
                      </p>
                    ) : null}
                    <span className="mt-4 inline-flex items-center gap-1 text-sm text-signal">
                      Open family landing <ArrowRight className="h-4 w-4" />
                    </span>
                  </PanelCard>
                </Link>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-4 text-sm">
            <Link href="/vaulthost/addons/" className="inline-flex items-center gap-1 text-signal">
              Add-ons and backup retainer <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/domains/" className="inline-flex items-center gap-1 text-signal">
              Catalog domain SKUs <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-1 text-signal">
              Support and DevOps retainers <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              VPS catalog from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              VPS is the self-serve compute family most buyers start with. Prices and feature
              bullets are read from the plan registry. Dedicated Metal
              {dedicated ? ` starts at ${paiseToRupees(dedicated.price_monthly_paise)}/mo` : ''} and
              WordPress
              {wordpress ? ` is ${paiseToRupees(wordpress.price_monthly_paise)}/mo` : ''} on their
              own landings.
            </p>
          </ScrollReveal>
          {VPS_PLANS.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {VPS_PLANS.map((plan) => (
                <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                  <p className="text-xs uppercase tracking-wider text-signal font-mono">
                    plan id {plan.id} · {plan.maturity ?? 'ga'}
                    {plan.is_popular ? ' · popular' : ''}
                  </p>
                  <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                  <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                  <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                    <div>
                      <div className="text-3xl font-semibold text-text-primary-v4">
                        {paiseToRupees(plan.price_monthly_paise)}
                        <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                      </div>
                      <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle. {CATALOG_TAX_CARD_NOTE}</p>
                    </div>
                    <div>
                      <div className="text-xl font-semibold text-text-primary-v4">
                        {paiseToRupees(plan.price_annual_paise)}
                        <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                      </div>
                      <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                    </div>
                  </div>
                  <ul className="mt-6 space-y-2">
                    {publicFeatures(plan.features).map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                        <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-8 flex flex-col sm:flex-row gap-3">
                    <Link
                      href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                    >
                      Order monthly <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href={`/vaulthost/checkout/?plan=${plan.id}&billing=annual`}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                    >
                      Order annual
                    </Link>
                  </div>
                </PanelCard>
              ))}
            </div>
          ) : (
            <PanelCard className="v4-panel p-6 max-w-3xl mx-auto">
              <p className="text-sm text-text-secondary-v4">
                No active VPS plans are published in this environment. Ask sales before you treat a
                public price as current.
              </p>
            </PanelCard>
          )}
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Signed-in cloud desks
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Cloud SKUs sell account inventory. Runtime appears when an adapter reports it. Entry
              prices below are registry list prices for the matching starter SKU. {CATALOG_TAX_CARD_NOTE}.
            </p>
          </ScrollReveal>
          <div className="overflow-x-auto rounded-2xl border border-hairline bg-ink">
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-hairline bg-ink-surface-2 text-text-muted-v4 uppercase tracking-wider text-[11px]">
                  <th className="py-4 px-5">Desk</th>
                  <th className="py-4 px-5">Starter SKU</th>
                  <th className="py-4 px-5">List price</th>
                  <th className="py-4 px-5">What ships</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {DESK_ROWS.map((desk) => {
                  const plan = getPlan(desk.planId);
                  return (
                    <tr key={desk.planId} className="hover:bg-ink-surface/40">
                      <td className="py-4 px-5 font-semibold text-text-primary-v4">
                        <Link href={desk.href} className="hover:text-signal">
                          {desk.name}
                        </Link>
                      </td>
                      <td className="py-4 px-5 font-mono text-text-secondary-v4">{desk.planId}</td>
                      <td className="py-4 px-5 text-signal">
                        {plan && plan.price_monthly_paise > 0
                          ? `${paiseToRupees(plan.price_monthly_paise)}/mo`
                          : 'Catalog'}
                      </td>
                      <td className="py-4 px-5 text-text-secondary-v4">{desk.ships}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-6 text-sm text-text-muted-v4 text-center">
            Serverless is an umbrella for the Workers, Pages, and Queues desks. There is no separate
            serverless SKU. Inference completions use the AI Gateway desk after a live probe.
          </p>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What checkout and fulfillment do
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Payment, atomic claim, and fulfillment are separate steps. An unpaid order does not
              create a reachable server.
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
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Related catalog items</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>
                  Daily Backup Retainer
                  {backup ? ` is ${paiseToRupees(backup.price_monthly_paise)}/mo` : ''} as its own
                  registry SKU. Restore requests follow the backup landing.
                </li>
                <li>
                  Domain SKUs sell a one-year registration. This site does not run a live availability
                  search. Fulfillment is staff or the registrar adapter.
                </li>
                <li>
                  SSL is requested against a paid hosting service that already has a domain. Issuance
                  uses the configured panel or staff. ssl-dv-starter is the paid request SKU.
                </li>
                <li>
                  There is no catalog DDoS SKU. Incidents go to Portal Support with the service id.
                </li>
                <li>
                  Custom compute checkout accepts calculator values. Named CPU generation, DIMM type,
                  and port speed are quote items.
                </li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What the portal keeps after you sign in
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Creates stay closed until a paid order exists on the same login. The desks show
              recorded fields. Empty credential states mean delivery is still pending.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PORTAL_DESKS.map((desk) => (
              <PanelCard key={desk.title} className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{desk.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{desk.detail}</p>
                <Link href={desk.href} className="mt-4 inline-flex items-center gap-1 text-sm text-signal">
                  Open desk <ArrowRight className="h-4 w-4" />
                </Link>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <Layers className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Action Gateway</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Irreversible admin operations use the Action Gateway. Low-risk steps are
                auto-approved and audit-logged. Medium-risk steps need an admin approval. Critical
                steps need two separate admin approvals. Customer checkout fulfillment is a separate
                plane: the order is claimed atomically, then staff or a node adapter provision the
                service.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Cloud className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Honest limits on this home page</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li>No counted global PoP fleet, metro ping SLA, or published serverless cold-start time.</li>
                <li>No live global CDN, WAF fleet, Workers isolate fleet, Pages CDN, edge KV, tunnel network, queue broker, or k3s cluster claim.</li>
                <li>No catalog DDoS SKU and no published scrubbing capacity.</li>
                <li>
                  {UPTIME_CLAIM
                    ? `${UPTIME_CLAIM.label} is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a control-plane target, not a customer-network guarantee.`
                    : 'Uptime figures stay in the claims registry.'}
                </li>
                <li>
                  {EDGE_CLAIM
                    ? `${EDGE_CLAIM.label} is ${renderClaimValue('edge_locations')} with status ${EDGE_CLAIM.status}.`
                    : 'Edge footprint stays in the claims registry.'}
                </li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <h2 className="v4-display text-2xl sm:text-3xl lg:text-4xl font-bold text-text-primary-v4">
                Offices you can reach
              </h2>
              <p className="text-xs sm:text-sm text-text-muted-v4 mt-1">
                Visits are by appointment. Phone and email come from the contact registry. Office
                cities are not checkout ids.
              </p>
            </div>
            <Link
              href="/vaulthost/status/"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-signal hover:underline"
            >
              System status <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            {OFFICES.map((office) => (
              <div key={office.id} className="p-4 rounded-2xl bg-ink border border-hairline space-y-1">
                <div className="font-semibold text-text-primary-v4">{office.city}</div>
                <div className="text-xs text-text-secondary-v4">
                  {office.region}, {office.country}
                </div>
                <div className="text-xs text-text-muted-v4">{office.focus}</div>
                <div className="text-xs text-signal">{office.timezone}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-10">
            Questions buyers ask on this page
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="v4-panel p-6">
                <h3 className="text-base font-medium text-text-primary-v4 mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <PanelCard className="v4-panel p-8 sm:p-10 text-center">
            <Globe className="w-8 h-8 text-signal mx-auto mb-4" />
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
              Start with a published plan
            </h2>
            <p className="text-text-secondary-v4 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
              Open checkout with a registry plan id, pay in INR plus GST, then use the portal for
              the service on that account. A free request allowance is unpublished.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3.5 justify-center">
              <Link
                href="/vaulthost/pricing/"
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-primary text-sm font-semibold"
              >
                Open the price catalog <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/portal/signup/"
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-secondary text-sm font-medium"
              >
                Create a portal account
              </Link>
            </div>
            <p className="mt-6 text-sm text-text-muted-v4">
              Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
              {CONTACT.phone.secondary}
            </p>
            <p className="mt-2 text-sm text-text-muted-v4">
              Sales: {CONTACT.email.sales} · {CONTACT.whatsapp.url}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
              <Link href="/vaulthost/compare/" className="inline-flex items-center gap-1 text-signal">
                Compare published plans <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/services/" className="inline-flex items-center gap-1 text-signal">
                All service landings <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/contact/" className="inline-flex items-center gap-1 text-signal">
                Contact sales <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </PanelCard>
        </div>
      </div>
    </div>
  );
}
