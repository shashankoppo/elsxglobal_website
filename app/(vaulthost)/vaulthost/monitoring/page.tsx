import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  Activity,
  ArrowRight,
  Check,
  Clock,
  Headphones,
  Receipt,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { USAGE_PERIOD_DAYS, USAGE_PRODUCT_CATALOG } from '@/lib/usage/explorer';

const VPS_PLANS = getActivePlans('vps')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const VPS_NANO = getPlan('vps-nano');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const METERED_PRODUCTS = USAGE_PRODUCT_CATALOG.filter((item) => item.coverage === 'metered');
const UNMETERED_PRODUCTS = USAGE_PRODUCT_CATALOG.filter((item) => item.coverage === 'unmetered');

const SHIPPED_PATHS = [
  {
    title: 'No monitoring catalog SKU',
    detail:
      'The plan registry has no monitoring category and no monitoring plan id. Checkout rejects ids that are not in the registry. This landing does not invent a host-pack tariff, a free observability tier, or a paid log-retention product.',
  },
  {
    title: 'Status page is this website',
    detail:
      'Open /vaulthost/status. The page calls GET /api/status, which runs in-process probes on this deployment. Those rows describe the control plane of this website. They do not sample customer attack traffic, and they are not a per-server health map.',
  },
  {
    title: 'Portal metrics need a hypervisor sample',
    detail:
      'A signed-in customer opens a hosting service desk and requests GET /api/portal/metrics for that service id. CPU, memory, disk, and network figures appear only when the assigned hypervisor adapter returns a live sample. Manual fulfillment and a missing adapter return available false.',
  },
  {
    title: 'Unpublished samples stay null',
    detail:
      'When telemetry is unpublished, the metrics routes keep cpu, ram, disk, and network as null. They do not paint zeros as a healthy idle server. The desk copy says live telemetry is unavailable and shows the reason the engine returned.',
  },
  {
    title: 'Usage explorer stores billing meters',
    detail: `Signed-in customers open /portal/usage. The explorer reads stored usage_records for ${USAGE_PERIOD_DAYS.join(', ')} day windows. Metered writers today are ${METERED_PRODUCTS.map((item) => item.label.toLowerCase()).join(', ')}. Unmetered products stay labeled. An empty meter is not painted as rupee-zero telemetry.`,
  },
  {
    title: 'Staff hours for incident follow-up',
    detail:
      'A support ticket can carry a service id and a downtime window. Hands-on review, change windows, and post-incident notes are quoted staff work on a support or DevOps retainer. Buying a retainer does not open a log search desk, a trace viewer, or an alert router.',
  },
];

const STATUS_PROBES = [
  {
    title: 'Application health',
    detail:
      'The app-health row reports this deployment as healthy or degraded, with a measured latency for the probe that just ran. A green row means this website answered. It does not mean a customer VM is idle or that a tenant attack was mitigated.',
  },
  {
    title: 'Authentication',
    detail:
      'The auth row reports connected, unconfigured, or an error from the identity service used by this deployment. An unconfigured row is unknown, not a fabricated login success.',
  },
  {
    title: 'Database and commerce schema',
    detail:
      'The database row reports the data plane used by this site. The schema row reports whether commerce tables and claim_order_for_fulfillment are ready. Checkout health depends on those rows.',
  },
  {
    title: 'OpenAPI, billing, and fulfillment',
    detail:
      'OpenAPI is generated in-process or marked unavailable. The billing row follows app health and the claim function. The fulfillment row reports manual staff credential delivery, or auto when healthy nodes are allocated. Fulfillment mode is a label, not a measured customer uptime history.',
  },
];

const METRICS_FACTS = [
  {
    title: 'Two customer metrics routes',
    detail:
      'GET or POST /api/portal/metrics takes serviceId and requires the owning account. GET /api/services/metrics takes id and the same ownership check. Both load identity columns only. Hosting passwords and infrastructure node keys stay out of the query and out of the JSON.',
  },
  {
    title: 'What a published sample contains',
    detail:
      'When the adapter reports, the payload can include CPU percent, memory used and total, disk used and total, network in and out, uptime seconds, and the service status. The source names the adapter that answered. last_updated is the time of that read, not a stored historical series.',
  },
  {
    title: 'What stays unpublished',
    detail:
      'Manual fulfillment, a missing adapter, or a hypervisor that does not answer returns available false, source none, and null samples. The reason string is shown on the service desk. This landing does not draw a CPU graph for that state.',
  },
  {
    title: 'No metrics history product',
    detail:
      'These routes return the latest live sample or an honest empty. They do not keep a year of points, a 15-second resolution SLA, or a multi-host dashboard. Refreshing the desk asks the hypervisor again. If the adapter is silent, the samples stay null.',
  },
];

const USAGE_FACTS = [
  {
    title: 'Stored rows only',
    detail:
      'The explorer at /portal/usage calls GET /api/portal/usage/explorer. Totals come from stored amount_paise on usage_records for the signed-in account. The API never invents a quantity for a product that was not written.',
  },
  {
    title: 'Metered writers today',
    detail: METERED_PRODUCTS.map(
      (item) => `${item.label}: ${item.note}`
    ).join(' '),
  },
  {
    title: 'Unmetered products stay labeled',
    detail: `${UNMETERED_PRODUCTS.map((item) => item.label).join(', ')} are listed as unmetered. A rate card alone is not a meter. The explorer does not paint those products as zero traffic or zero spend.`,
  },
  {
    title: 'Usage is not server telemetry',
    detail:
      'GB-hours, tunnel-hours, and token counts are billing records. They are not CPU graphs, not request traces, and not a substitute for the status page. Uninvoiced explorer tax is quoted from the stored buyer country until a usage invoice stores tax.',
  },
];

const FAQS = [
  {
    question: 'Is there a VaultHost monitoring SKU I can buy?',
    answer:
      'No. The plan registry has no monitoring category. This landing does not sell a host pack, a log-retention tier, or a free observability plan. Related paid paths are a hosting service whose desk can show telemetry, and staff retainers when you need incident follow-up.',
  },
  {
    question: 'What does /vaulthost/status actually probe?',
    answer:
      'It probes this website’s control plane: application health, authentication, database, commerce schema, OpenAPI, billing readiness, and fulfillment mode. GET /api/status is the JSON contract. Those probes are not customer attack traffic and not a 90-day uptime chart.',
  },
  {
    question: 'When will my server desk show CPU, RAM, and disk?',
    answer:
      'After the service exists on your account, open /portal/service/ and the service id. Telemetry appears only when a hypervisor adapter reports a live sample. Staff credential delivery does not report CPU graphs. If the adapter is silent, the desk says live telemetry is unavailable.',
  },
  {
    question: 'Do unpublished metrics show as zero?',
    answer:
      'No. Unpublished samples stay null. available is false. The routes do not invent idle percentages. A missing sample is not a healthy 0 percent CPU reading.',
  },
  {
    question: 'Does this page ship logs, traces, or anomaly alerts?',
    answer:
      'No. There is no log aggregation desk, no distributed-trace viewer, no APM endpoint catalog, and no anomaly or composite alert product. Alert routing to a third-party on-call tool is not published here.',
  },
  {
    question: 'What does the usage explorer store?',
    answer: `It stores and rolls up usage_records for the signed-in account. Windows are ${USAGE_PERIOD_DAYS.join(', ')} days. Metered writers today are object storage GB-hours, tunnel-hours, and successful AI gateway token counts. Other catalog products remain unmetered.`,
  },
  {
    question: 'Can I buy a VPS and treat that as a monitoring product?',
    answer: VPS_NANO
      ? `A VPS SKU such as ${VPS_NANO.id} is a hosting catalog row. After credentials, the service desk can show a hypervisor sample when one exists. Buying the VPS does not open a monitoring SKU, a log index, or an uptime-check fleet.`
      : 'A VPS SKU is a hosting catalog row. The service desk can show a hypervisor sample when one exists. That is not a monitoring product.',
  },
  {
    question: 'Is there a published monitoring SLA or resolution clock on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a metric resolution, a retention period, or a 90-day uptime history. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a monitoring-product guarantee.`
      : 'This landing does not publish a metric resolution, a retention period, or a 90-day uptime history. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for incident review that is not in the catalog?',
    answer: `Open Portal Support with the service id, or use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted retainer is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function MonitoringPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultMonitor"
        eyebrowIcon="activity"
        title={
          <>
            Control-plane probes.{' '}
            <span className="text-signal">Telemetry only when a hypervisor reports it.</span>
          </>
        }
        description={`VaultHost does not sell a monitoring SKU and does not run a public observability fleet. /vaulthost/status probes this website’s control plane. The portal service desk publishes CPU, memory, disk, and network only when a hypervisor returns a live sample. Unpublished samples stay null. The usage explorer stores billing meters, not fake zero traffic. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/status/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open platform status <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/login/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Sign in for service telemetry
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Monitoring plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Live</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">In-process status probes</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Null</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Unpublished hypervisor samples</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}, local support</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships for monitoring today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in monitoring desk, no log index, and no alert router.
                This landing maps the paths that do exist: the public status page, portal
                metrics when a hypervisor reports, the usage explorer, and staff hours
                for quoted follow-up.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Activity className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Clock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Receipt className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                  <p className="text-text-secondary-v4">{item.detail}</p>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Status probes are this website’s control plane
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              /vaulthost/status reads GET /api/status. The JSON provenance is live.
              Historical 90-day charts are not claimed until an external monitor is
              wired. A green operator probe does not prove a customer node is healthy.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {STATUS_PROBES.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <p className="text-sm text-text-muted-v4 text-center mt-8">
            Incident updates: {CONTACT.email.support} · {CONTACT.phone.primary}
          </p>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Portal metrics: a live sample or an honest empty
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The service desk at /portal/service/ asks /api/portal/metrics for one
              owned service. Metrics publish telemetry only when a hypervisor reports
              it. Passwords and node keys are never part of that payload.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {METRICS_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Usage explorer stores billing meters
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              /portal/usage is a signed-in billing desk. It is not a substitute for
              status probes or hypervisor telemetry. Empty meters stay empty.
              Unmetered products stay labeled.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {USAGE_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link href="/portal/usage/" className="inline-flex items-center gap-2 text-sm text-signal">
              Open the usage explorer after sign-in <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Related catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices come from the plan registry. {CATALOG_TAX_NOTE} These SKUs
              are not a monitoring product. They are hosting services whose desks can
              show telemetry after a hypervisor reports, and staff hours when you need
              incident follow-up.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {VPS_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · hosting desk
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                  <div>
                    <div className="text-3xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_monthly_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">{CATALOG_TAX_CARD_NOTE}</p>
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
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  Catalog vCPU, RAM, disk, and bandwidth are labels. This SKU does not
                  sell a monitoring tariff. Telemetry on the service desk still waits
                  for a hypervisor sample.
                </p>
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

            {[DEVOPS, SUPPORT_PRO, SUPPORT_STARTER].filter(Boolean).map((plan) => (
              <PanelCard key={plan!.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan!.id} · {plan!.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan!.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan!.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(plan!.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                {plan!.retainer_hours_monthly ? (
                  <p className="mt-4 text-sm text-text-secondary-v4">
                    {plan!.retainer_hours_monthly} engineering hours per month on this registry row.
                    Unused hours do not roll over unless the row says otherwise.
                  </p>
                ) : null}
                <p className="text-xs text-text-muted-v4 mt-4">
                  Hours on this row are staff work. Buying the retainer does not open a
                  log search desk, a trace viewer, or an alert router.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan!.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/retainers/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Retainer catalog
                  </Link>
                </div>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              How to read each surface
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Use the public status page for this website. Use the service desk for
              one owned server. Use the usage explorer for stored billing meters.
              Do not treat any of those as a customer-attack dashboard.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no monitoring plan id. Do not check out a SKU that is not in the registry.</li>
                <li>Open /vaulthost/status for live control-plane probes of this website.</li>
                <li>If you need a server desk, order a VPS SKU, wait for credentials, then open /portal/service/. {CATALOG_TAX_CARD_NOTE}.</li>
                <li>Read telemetry only when the desk reports a live sample. Treat null as unpublished.</li>
                <li>Open /portal/usage for stored meters. Do not read an empty unmetered product as zero traffic.</li>
                <li>If you need incident follow-up, open Portal Support with the service id, or ask sales about a retainer.</li>
              </ol>
              <Link
                href="/vaulthost/status/"
                className="text-sm text-signal inline-flex items-center gap-1 mt-4"
              >
                Read live status <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Activity className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">What this landing will not invent</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                This page does not publish a metric resolution, a retention year, a
                host count, an integration catalog, or a 30-second uptime check from
                remote cities. Those figures are not shipped. The status page does
                not fabricate a 90-day history.
              </p>
              <p className="text-sm text-text-muted-v4">
                If a probe fails, retry or contact {CONTACT.email.support}. That
                message is not a customer-node dashboard and not an attack-traffic
                report.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as an observability fleet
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

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-t border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no monitoring SKU on this page. Do not check out an id that is not in the registry.</li>
                  <li>Read /vaulthost/status for this website’s control plane.</li>
                  <li>If you already own a server, open the service desk and refresh telemetry.</li>
                  <li>If samples are null, treat that as unpublished. Do not assume idle zeros.</li>
                  <li>Open the usage explorer for stored meters, not for CPU graphs.</li>
                  <li>Keep {CONTACT.email.support} and the service id when you open a ticket.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/status/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Platform status <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/vps/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VPS catalog <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/read-control-plane-status-and-telemetry/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How monitoring actually ships <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Contact sales <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No monitoring SKU, log index, trace viewer, or APM catalog is published.</li>
                  <li>No anomaly alerts, composite alerts, or third-party on-call routing.</li>
                  <li>No remote-city uptime-check fleet and no fabricated 90-day history.</li>
                  <li>Unpublished hypervisor samples stay null. Zeros are not dressed as telemetry.</li>
                  <li>Status probes describe this website’s control plane, not customer attack traffic.</li>
                  <li>Usage explorer rows are billing meters. Unmetered products are labeled, not painted as zero.</li>
                  <li>Metrics routes never return hosting passwords or infrastructure node keys.</li>
                  <li>Support and DevOps retainers are staff hours. They do not open an observability desk.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
