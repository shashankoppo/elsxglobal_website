import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Cloud,
  Headphones,
  IndianRupee,
  KeyRound,
  Layers,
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
import { MAX_AI_KEYS } from '@/lib/ai/gatewayDesk';
import { MAX_CACHE_TTL, MAX_POLICY_ROWS as MAX_CDN_POLICIES, MIN_CACHE_TTL } from '@/lib/cdn/inventory';
import { MAX_WORKLOAD_ROWS } from '@/lib/containers/inventory';
import { DNS_RECORD_TYPES } from '@/lib/dns/records';
import { MAX_KEY_LENGTH, MAX_VALUE_BYTES } from '@/lib/kv/keys';
import { DATABASE_ENGINES, DATABASE_REGIONS, MAX_DATABASE_NAME } from '@/lib/managed-db/inventory';
import { MAX_DEPLOYMENTS } from '@/lib/pages/inventory';
import { MAX_MAX_LENGTH, MAX_MESSAGE_ROWS } from '@/lib/queues/inventory';
import { MAX_OBJECT_BYTES, STORAGE_REGIONS } from '@/lib/storage/objectKeys';
import { MAX_SCRIPT_BYTES } from '@/lib/workers/inventory';
import { MAX_POLICY_ROWS as MAX_WAF_POLICIES } from '@/lib/waf/inventory';
import {
  USAGE_PERIOD_DAYS,
  USAGE_PRODUCT_CATALOG,
  USAGE_ROW_LIMIT,
} from '@/lib/usage/explorer';
import {
  getActivePlans,
  paiseToRupees,
  type PlanCategory,
  type PlanDefinition,
} from '@/lib/platform/plan-registry';

const INDIA_GST_LABEL = indiaCatalogGstLabel();
const EXPORT_GST_LABEL = exportCatalogGstLabel();
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');
const MAX_OBJECT_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));
const SCRIPT_KB = Math.round(MAX_SCRIPT_BYTES / 1024);
const KV_VALUE_KB = Math.round(MAX_VALUE_BYTES / 1024);
const METERED_PRODUCTS = USAGE_PRODUCT_CATALOG.filter((entry) => entry.coverage === 'metered');
const UNMETERED_PRODUCTS = USAGE_PRODUCT_CATALOG.filter((entry) => entry.coverage === 'unmetered');

function cheapestActive(category: PlanCategory): PlanDefinition | undefined {
  const plans = getActivePlans(category).filter((plan) => plan.price_monthly_paise > 0);
  if (plans.length === 0) return undefined;
  return plans.reduce((lowest, plan) =>
    plan.price_monthly_paise < lowest.price_monthly_paise ? plan : lowest
  );
}

function publicFeatures(features: string[]): string[] {
  return features.filter((feature) => !/ddos/i.test(feature));
}

const DESKS: Array<{
  name: string;
  category: PlanCategory;
  landing: string;
  portal: string;
  inventory: string;
  runtime: string;
  limits: string;
}> = [
  {
    name: 'Object storage',
    category: 'object_storage',
    landing: '/vaulthost/storage/',
    portal: '/portal/cloud/storage/',
    inventory: 'Account buckets and objects on this deployment. Bytes sit on the platform file store unless an object-store adapter is configured.',
    runtime: 'Desk reports platform file store or a configured object-store adapter. A public replica map is unpublished.',
    limits: `Max object ${MAX_OBJECT_MB} MB. Region names are inventory labels: ${STORAGE_REGIONS.map((region) => region.label).join(', ')}.`,
  },
  {
    name: 'Managed databases',
    category: 'managed_db',
    landing: '/vaulthost/managed-databases/',
    portal: '/portal/cloud/database/',
    inventory: `PostgreSQL 17 or MySQL 8 request rows. Engines on the desk: ${DATABASE_ENGINES.join(', ')}. Name length up to ${MAX_DATABASE_NAME}.`,
    runtime: 'Host, port, and database name appear after they are recorded. The query runner stays unattached until credentials are recorded.',
    limits: `City names are inventory labels: ${DATABASE_REGIONS.map((region) => region.label).join(', ')}. SQL stays unattached until a PostgreSQL host and credentials are recorded.`,
  },
  {
    name: 'DNS zones',
    category: 'dns',
    landing: '/vaulthost/dns/',
    portal: '/portal/cloud/dns/',
    inventory: `Zone and record inventory. Record types stored: ${DNS_RECORD_TYPES.join(', ')}.`,
    runtime: 'Public resolution follows registrar nameserver delegation and the configured DNS backend.',
    limits: 'Query latency, PoP count, and anycast DNS are unpublished.',
  },
  {
    name: 'KV',
    category: 'kv_store',
    landing: '/vaulthost/kv/',
    portal: '/portal/cloud/kv/',
    inventory: 'Account namespaces and string keys for application config.',
    runtime: 'Values live in platform inventory. This is not edge KV.',
    limits: `Keys up to ${MAX_KEY_LENGTH} characters. Values up to ${KV_VALUE_KB} KB. Read time is unpublished.`,
  },
  {
    name: 'Workers',
    category: 'edge_compute',
    landing: '/vaulthost/workers/',
    portal: '/portal/cloud/workers/',
    inventory: 'Worker name, planned route, and source stored for the signed-in account.',
    runtime: 'Runtime status is reported on the desk when an adapter answers. A loopback adapter is not a fleet.',
    limits: `Source up to ${SCRIPT_KB} KB. Latency and cold-start time are unpublished.`,
  },
  {
    name: 'Pages',
    category: 'pages',
    landing: '/vaulthost/pages/',
    portal: '/portal/cloud/pages/',
    inventory: 'Project name, git remote, branch, build command, and optional hostname.',
    runtime: 'Builder status is reported on the desk. Creating a project does not publish a CDN preview URL.',
    limits: `Up to ${MAX_DEPLOYMENTS} stored deployment rows per project when they exist.`,
  },
  {
    name: 'Queues',
    category: 'queues',
    landing: '/vaulthost/queues/',
    portal: '/portal/cloud/queues/',
    inventory: 'Queue names, optional max length, and an optional failed-queue name.',
    runtime: 'Publish, consume, and purge stay closed until a broker is attached. The default desk states that no live broker is attached.',
    limits: `Max length, when set, is between 1 and ${MAX_MAX_LENGTH.toLocaleString('en-IN')}. The desk lists up to ${MAX_MESSAGE_ROWS} stored message rows when they exist.`,
  },
  {
    name: 'Tunnels',
    category: 'tunnels',
    landing: '/vaulthost/tunnel/',
    portal: '/portal/cloud/tunnels/',
    inventory: 'Named tunnel records and a hashed token. The token is shown once at create.',
    runtime: 'Traffic moves after your connector registers with this ingress.',
    limits: 'This is not a live global tunnel map.',
  },
  {
    name: 'Containers',
    category: 'containers',
    landing: '/vaulthost/containers/',
    portal: '/portal/cloud/containers/',
    inventory: 'Namespace and workload names plus image references you store.',
    runtime: 'Orchestrator status is reported on the desk. Scale, restart, and log tail stay unavailable until an orchestrator is attached.',
    limits: `Up to ${MAX_WORKLOAD_ROWS} stored workload rows. Replica counts, CPU, and memory are unpublished.`,
  },
  {
    name: 'CDN policy',
    category: 'cdn',
    landing: '/vaulthost/cdn/',
    portal: '/portal/cloud/cdn/',
    inventory: 'Policy names, domains, origins, and cache TTL for the signed-in account.',
    runtime: 'The edge CDN connector is later. Saving policy does not push a live cache or publish hit rates.',
    limits: `TTL ${MIN_CACHE_TTL}–${MAX_CACHE_TTL} seconds. Up to ${MAX_CDN_POLICIES} policy rows. A PoP map is unpublished.`,
  },
  {
    name: 'WAF policy',
    category: 'waf',
    landing: '/vaulthost/waf/',
    portal: '/portal/cloud/waf/',
    inventory: 'Detect or block mode and ruleset metadata for the signed-in account.',
    runtime: 'The edge WAF connector is later. Saving a rule does not enforce live blocking or count hits.',
    limits: `Up to ${MAX_WAF_POLICIES} policy rows. This is not a scrubbing network.`,
  },
  {
    name: 'AI Gateway',
    category: 'ai_services',
    landing: '/vaulthost/ai-gateway/',
    portal: '/portal/cloud/ai/',
    inventory: `Account keys. The full secret is shown once. Up to ${MAX_AI_KEYS} keys.`,
    runtime: 'Completions run on this deployment after a successful gateway probe.',
    limits: 'A cache-savings percentage and a separate public AI hostname are unpublished.',
  },
];

const CHECKOUT_STEPS = [
  {
    label: '1. Pick a registry cloud-desk SKU',
    detail:
      'Checkout accepts plan ids from the plan registry. Each desk below lists its entry SKU and monthly rupee price. Tax at checkout follows the buyer billing country. A number that is absent from the registry is not a VaultHost price.',
  },
  {
    label: '2. Pay in INR plus GST',
    detail: `List prices on this page are INR. ${INDIA_GST_LABEL} is applied on the India billing profile. ${EXPORT_GST_LABEL} applies to non-India buyers. Missing billing country uses the checkout default IN. PCI-DSS compliant payment processing is via Razorpay. An unpaid order does not open the desk.`,
  },
  {
    label: '3. Open the signed-in portal desk',
    detail:
      'After the plan is on the account, create inventory from the matching portal path. Empty inventory stays empty. The desk does not invent sample buckets, keys, or policies.',
  },
  {
    label: '4. Read adapter status on the desk',
    detail:
      'Inventory CRUD is the shipped control plane. Runtime, connector health, cache hits, broker delivery, and live blocking appear only when that adapter is configured and answers.',
  },
];

const FAQS = [
  {
    question: 'What does this cloud hub sell?',
    answer:
      'Paid signed-in inventory desks: storage, managed databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and AI Gateway keys. Usage explorer reads stored meter rows. Hosting families such as VPS stay on their own landings.',
  },
  {
    question: 'Does buying a cloud-desk SKU put my app on a global fleet?',
    answer:
      'Those SKUs sell signed-in inventory desks. Runtime, cache hits, and adapter status appear on the desk when configured. A counted PoP fleet, live global CDN, edge KV, isolate fabric, queue broker fleet, and container orchestrator fleet are unpublished on this site.',
  },
  {
    question: 'Are storage and database city names live regions?',
    answer: `No. Storage labels include ${STORAGE_REGIONS.map((region) => region.label).join(', ')}. Database labels include ${DATABASE_REGIONS.map((region) => region.label).join(', ')}. Those names are inventory labels. Self-serve hosting checkout ids live on the data-centers landing.`,
  },
  {
    question: 'Where do the rupee figures come from?',
    answer:
      'Every list price on this page is read from the plan registry in paise and converted for display. Checkout uses the same catalog.',
  },
  {
    question: 'Is there a published uptime or edge footprint on this page?',
    answer:
      UPTIME_CLAIM && EDGE_CLAIM
        ? `${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. ${EDGE_CLAIM.label} is ${renderClaimValue('edge_locations')} with status ${EDGE_CLAIM.status}. Those figures are control-plane claims, not a metro ping SLA or a counted PoP map.`
        : 'Availability and edge-footprint figures stay in the claims registry. This landing does not invent a PoP count or a customer-network SLA.',
  },
  {
    question: 'How do I get help before or after I pay?',
    answer: `Sales for a size outside the catalog is ${CONTACT.email.sales}. Support is ${CONTACT.email.support}, ${CONTACT.phone.primary}, or ${CONTACT.phone.secondary}. WhatsApp is ${CONTACT.whatsapp.url}.`,
  },
];

export default function CloudContent() {
  const paidDeskCount = DESKS.filter((desk) => cheapestActive(desk.category)).length;

  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost cloud hub"
        eyebrowIcon={Cloud}
        title={
          <>
            Signed-in cloud desks.{' '}
            <span className="text-signal">Inventory first. Adapter status on the desk.</span>
          </>
        }
        description="VaultHost cloud is premium India-first account control. Lead reasons are data sovereignty, INR plus GST billing, and local engineering support. You buy a registry SKU, then keep tenant inventory on the matching portal desk. Runtime adapters report honestly. A live global CDN, WAF fleet, isolate fabric, edge KV, tunnel map, queue broker, or container orchestrator is unpublished here."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/portal/cloud/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open the signed-in cloud desks <ArrowRight className="h-4 w-4" />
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
                {paidDeskCount} desks
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Paid inventory SKUs on this hub</div>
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
            <div className="text-center mb-12">
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
                Why teams buy these desks
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                This hub lists shipped cloud desks, registry prices, portal paths, adapter states,
                and published limits. It is a product map for signed-in inventory.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Shield className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Data sovereignty</h3>
              <p className="text-text-secondary-v4">
                Tenant inventory stays on this VaultHost account. Storage and database city names
                are inventory labels. Hosting checkout ids and office cities are listed on their own
                landings.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <IndianRupee className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">INR plus GST</h3>
              <p className="text-text-secondary-v4">
                Prices are stored as paise in the plan registry and shown here in rupees. {CATALOG_TAX_NOTE}{' '}
                An Indian GSTIN is optional for B2B invoices. PCI-DSS compliant payment processing is via Razorpay.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Headphones className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Local engineering support</h3>
              <p className="text-text-secondary-v4">
                After a plan is on the account, open Portal Support, {CONTACT.email.support}, or{' '}
                {CONTACT.phone.primary}. Sales for a size outside the catalog is {CONTACT.email.sales}.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Inventory versus adapter runtime
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Saving a row is inventory. A live adapter is a separate report on the signed-in desk.
              Until that adapter is configured, the desk states the absent runtime instead of painting
              a fleet.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <KeyRound className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">What ships today</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                  <span>Paid plan-registry SKUs for each inventory desk listed below.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                  <span>Signed-in portal CRUD scoped to the account. Empty inventory stays empty.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                  <span>Adapter or probe status on the desk when the operator configured one.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                  <span>Usage explorer of stored meter rows for products that write usage_records.</span>
                </li>
              </ul>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Layers className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">What stays later or unpublished</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li>Live global CDN push, cache hit rates, and a PoP map.</li>
                <li>Live WAF blocking, hit counts, and a scrubbing network.</li>
                <li>A worldwide isolate deploy, Pages CDN preview, or edge KV replica map.</li>
                <li>A live queue broker, tunnel fleet map, or counted container orchestrator.</li>
                <li>A catalog DDoS SKU, published cold-start time, or metro ping SLA.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div id="desks" className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Shipped cloud desks
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Entry list prices come from the plan registry. {CATALOG_TAX_CARD_NOTE}. Family
              landings describe each desk. Portal paths require a signed-in session.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {DESKS.map((desk) => {
              const entry = cheapestActive(desk.category);
              const plans = getActivePlans(desk.category)
                .filter((plan) => plan.price_monthly_paise > 0)
                .slice()
                .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
              return (
                <PanelCard key={desk.category} className="v4-panel h-full flex flex-col p-6">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <h3 className="text-xl font-medium text-text-primary-v4">{desk.name}</h3>
                    <span className="text-sm font-mono text-signal shrink-0">
                      {entry ? `${paiseToRupees(entry.price_monthly_paise)}/mo` : 'Catalog'}
                    </span>
                  </div>
                  {entry ? (
                    <p className="text-xs text-text-muted-v4 font-mono mb-3">
                      entry plan {entry.id}
                      {entry.maturity ? ` · ${entry.maturity}` : ''} · {CATALOG_TAX_CARD_NOTE}
                    </p>
                  ) : (
                    <p className="text-xs text-text-muted-v4 mb-3">
                      No active paid SKU is published for this desk in this environment.
                    </p>
                  )}
                  <p className="text-sm text-text-secondary-v4 leading-relaxed">{desk.inventory}</p>
                  <p className="text-sm text-text-secondary-v4 leading-relaxed mt-2">{desk.runtime}</p>
                  <p className="text-sm text-text-muted-v4 leading-relaxed mt-2">{desk.limits}</p>
                  {plans.length > 1 ? (
                    <ul className="mt-4 space-y-1 text-xs text-text-muted-v4 font-mono">
                      {plans.map((plan) => (
                        <li key={plan.id}>
                          {plan.id} · {paiseToRupees(plan.price_monthly_paise)}/mo
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {entry ? (
                    <ul className="mt-4 space-y-1">
                      {publicFeatures(entry.features).slice(0, 4).map((feature) => (
                        <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                          <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-6 flex flex-col sm:flex-row gap-3">
                    {entry ? (
                      <Link
                        href={`/vaulthost/checkout/?plan=${entry.id}&billing=monthly`}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-btn v4-btn-primary text-sm font-medium"
                      >
                        Order {entry.id} <ArrowRight className="h-4 w-4" />
                      </Link>
                    ) : null}
                    <Link
                      href={desk.landing}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-btn v4-btn-secondary text-sm font-medium"
                    >
                      Desk landing
                    </Link>
                    <Link
                      href={desk.portal}
                      className="inline-flex items-center gap-1 text-sm text-signal self-center"
                    >
                      Portal desk <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </PanelCard>
              );
            })}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Usage explorer
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The signed-in usage desk reads stored usage_records. It does not invent quantities, and
              it does not paint unmetered products as zero telemetry. There is no separate usage SKU.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Metered writers</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {METERED_PRODUCTS.map((entry) => (
                  <li key={entry.id}>
                    <span className="text-text-primary-v4 font-medium">{entry.label}</span>
                    {entry.unit ? ` · ${entry.unit}` : ''}
                    <span className="block text-text-muted-v4 mt-1">{entry.note}</span>
                  </li>
                ))}
              </ul>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Unmetered inventory</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                {UNMETERED_PRODUCTS.map((entry) => (
                  <li key={entry.id}>
                    {entry.label}: {entry.note}
                  </li>
                ))}
              </ul>
            </PanelCard>
          </div>
          <p className="text-sm text-text-muted-v4 text-center mt-8">
            Explorer windows are {USAGE_PERIOD_DAYS.join(', ')} days. A window returns at most{' '}
            {USAGE_ROW_LIMIT.toLocaleString('en-IN')} stored rows. Settlement is INR. Meter totals
            stay ex-GST until staff issue a usage invoice. Uninvoiced usage is not auto-charged.
          </p>
          <div className="mt-6 text-center">
            <Link href="/portal/usage/" className="inline-flex items-center gap-2 text-sm text-signal">
              Open usage and cost <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-10">
            How a cloud-desk order becomes a signed-in desk
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {CHECKOUT_STEPS.map((step) => (
              <PanelCard key={step.label} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{step.label}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{step.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <Shield className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Compliance phrases used here</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                ISO 27001-aligned is the compliance phrase used on this site. Tenant desks stay
                account-scoped after sign-in.
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="bg-ink px-3 py-1.5 rounded-full border border-hairline text-xs text-text-primary-v4">
                  ISO 27001-aligned
                </span>
                <span className="bg-ink px-3 py-1.5 rounded-full border border-hairline text-xs text-text-primary-v4">
                  PCI-DSS compliant payment processing via Razorpay
                </span>
              </div>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Cloud className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Honest limits on this hub</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li>No counted global PoP fleet, metro ping SLA, or published serverless cold-start time.</li>
                <li>No live global CDN, WAF fleet, isolate fleet, Pages CDN, edge KV, tunnel map, queue broker, or counted orchestrator claim.</li>
                <li>No catalog DDoS SKU and no published scrubbing capacity.</li>
                <li>Custom compute estimator lives on the pricing catalog. This hub lists desk SKUs.</li>
                <li>
                  {UPTIME_CLAIM
                    ? `${UPTIME_CLAIM.label} is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a control-plane target.`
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

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-10">
            Questions buyers ask on this hub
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
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="v4-display text-3xl font-bold text-text-primary-v4 mb-4">
            Next step after you read this hub
          </h2>
          <p className="text-text-secondary-v4 mb-8">
            Open a registry desk SKU, sign in, then keep inventory on the matching portal path.
            Workers, Pages, and Queues also have an umbrella landing at /vaulthost/serverless/.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-3">
            <Link
              href="/vaulthost/pricing/"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
            >
              Open the price catalog <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/portal/signup/"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
            >
              Create an account
            </Link>
            <Link
              href="/vaulthost/serverless/"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn border border-hairline text-sm text-text-secondary-v4"
            >
              Serverless desks
            </Link>
          </div>
          <p className="mt-8 text-sm text-text-muted-v4">
            Support: {CONTACT.email.support} · {CONTACT.phone.primary}
          </p>
        </div>
      </div>
    </div>
  );
}
