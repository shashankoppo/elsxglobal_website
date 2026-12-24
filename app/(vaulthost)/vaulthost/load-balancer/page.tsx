import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Globe,
  Headphones,
  Lock,
  Network,
  Server,
  Ticket,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { MAX_ORIGIN_URL, MAX_POLICY_ROWS } from '@/lib/cdn/inventory';

const CDN_STARTER = getPlan('cdn-starter');
const CDN_PRO = getPlan('cdn-pro');
const VPS_STANDARD = getPlan('vps-standard');
const TUNNEL_STARTER = getPlan('tunnel-starter');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const CDN_PLANS = [CDN_STARTER, CDN_PRO].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const ADJACENT_COMPUTE = [VPS_STANDARD, TUNNEL_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const CDN_FACTS = [
  {
    title: 'Signed-in CDN desk',
    detail:
      'GET and POST /api/cloud/cdn require a signed-in session. After sign-in, /portal/cloud/cdn lists this account’s policies. Anonymous visitors cannot read or write policy. Empty lists stay empty.',
  },
  {
    title: 'One origin URL per policy row',
    detail: `A policy records a name, optional domain, optional origin URL, and cache TTL. Origin URLs are http or https and stop at ${MAX_ORIGIN_URL} characters. Saving an origin does not health-check that origin, pool several backends, or fail traffic over.`,
  },
  {
    title: `Up to ${MAX_POLICY_ROWS} policy rows`,
    detail: `The desk stores at most ${MAX_POLICY_ROWS} policy rows for the signed-in account. That cap is inventory size. It is not a request-per-second budget, an origin-pool size, or a published traffic ceiling.`,
  },
  {
    title: 'Adapter later, metrics unpublished',
    detail:
      'Cache hit rate, PoP list, and bandwidth stay unpublished. The desk reports that the edge-cdn connector is later. Storing TTL is not a live cache push and is not a load balancer.',
  },
  {
    title: 'No Load Balancer desk on the cloud hub',
    detail:
      'The portal cloud hub lists storage, databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, onion mappings, and the AI Gateway. There is no Load Balancer desk, no origin-pool console, and no health-check dashboard on that hub.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No Load Balancer catalog SKU',
    detail:
      'The plan registry has no load-balancer category and no VaultLoadBalancer plan id. Checkout rejects ids that are not in the registry. This landing does not invent a free balancer, a Pro geographic routing pack, or a Business unlimited-origin tariff.',
  },
  {
    title: 'CDN stores one origin, not a pool',
    detail: CDN_STARTER
      ? `${CDN_STARTER.name} (${CDN_STARTER.id}) sells CDN policy inventory on /portal/cloud/cdn. Catalog bullets are a policy console, origin and domain fields, cache TTL, and a manual edge push until the adapter is live. Multi-origin load balancing is not published.`
      : 'CDN plans sell policy inventory. Multi-origin load balancing is not published.',
  },
  {
    title: 'Hosting inventory after credentials',
    detail: VPS_STANDARD
      ? `${VPS_STANDARD.name} (${VPS_STANDARD.id}) is a catalog VPS size. Checkout is INR plus GST. Staff deliver credentials until a node adapter is assigned. The portal service desk shows IP and console fields only after they are recorded. A paid server is not a managed load balancer.`
      : 'Hosting SKUs sell catalog compute. A paid server is not a managed load balancer.',
  },
  {
    title: 'Tunnel inventory is one local target',
    detail: TUNNEL_STARTER
      ? `${TUNNEL_STARTER.name} (${TUNNEL_STARTER.id}) stores tunnel records on /portal/cloud/tunnels. A hostname carries traffic only after ingress is configured and a connector registers. That path maps one local target. It is not origin pooling, weighted routing, or automatic failover.`
      : 'Tunnel plans store inventory. A connector is required before a hostname carries traffic. That is not a load balancer.',
  },
  {
    title: 'DNS stores records, not steering',
    detail:
      'VaultDNS on /portal/cloud/dns stores zones and records for the signed-in account. Public resolution depends on registrar nameserver delegation and the configured DNS backend. Stored A or CNAME rows are not geographic steering, health-checked failover, or a traffic-policy product.',
  },
  {
    title: 'This website has its own control-plane proxy',
    detail:
      'Public TLS and reverse proxy on this deployment terminate at the operator stack. The API gateway routes auth, REST, and storage and rate-limits those surfaces. That keeps this website reachable. It is not a customer load balancer product, not origin health checks for customer backends, and not a global L4 or L7 plane.',
  },
  {
    title: 'Status probes this website only',
    detail:
      'GET /api/health and /vaulthost/status probe this website’s control plane. Those probes are not customer origin health checks, not a failover clock, and not a published request-per-second figure.',
  },
  {
    title: 'No live load-balancer plane',
    detail:
      'This platform does not run customer round-robin, weighted canaries, geographic steering, least-connections routing, IP-hash affinity, active HTTP or TCP origin checks, SSL offload for customer origins, or a published failover time. Custom traffic work is a quoted retainer, not a catalog balancer product.',
  },
];

const FAQS = [
  {
    question: 'Is there a Load Balancer SKU I can buy?',
    answer:
      'No. The plan registry has no Load Balancer category and no load-balancer plan id. This landing does not sell origin pools, geographic traffic steering, or a free balancer tier. Checkout rejects ids that are not published.',
  },
  {
    question: 'Can I store an origin today?',
    answer: CDN_STARTER
      ? `You can buy ${CDN_STARTER.id}, sign in, and create a CDN policy on /portal/cloud/cdn. The desk stores one origin URL, an optional domain, and cache TTL. Saving an origin does not attach a live CDN or a health-checked pool until an adapter is live.`
      : 'CDN plans store origin and TTL policy. Live pooling is not published.',
  },
  {
    question: 'Does the CDN desk load-balance across several origins?',
    answer:
      'No. Each policy row stores one origin URL. The desk does not publish origin pools, weighted splits, session affinity, or failover. Adapter status stays later until the connector is real. Cache hit rates stay unpublished.',
  },
  {
    question: 'Does a paid VPS include a managed load balancer?',
    answer: VPS_STANDARD
      ? `${VPS_STANDARD.name} (${VPS_STANDARD.id}) sells a catalog VPS size from the plan registry. Staff deliver credentials. After credentials exist, you operate the guest. That is not a managed origin pool, not published health checks, and not a failover SLA.`
      : 'Hosting SKUs sell catalog compute. They do not include a managed load balancer product.',
  },
  {
    question: 'Can a tunnel or DNS record replace a load balancer?',
    answer:
      'No. A tunnel stores inventory and a local target. DNS stores zones and records. Neither desk publishes multi-backend health checks, weighted routing, or automatic failover. Public DNS still needs registrar delegation.',
  },
  {
    question: 'Does this website sit behind a proxy?',
    answer:
      'Yes, for this deployment. Public TLS and reverse proxy terminate at the operator stack. The API gateway routes auth, REST, and storage and returns 429 when a client exceeds the zone. That is operator protection for this website. It is not a customer Load Balancer product.',
  },
  {
    question: 'Is there a public load-balancer API or hostname?',
    answer:
      'No. There is no /portal/cloud/load-balancer desk, no /api/cloud/load-balancer route, and no public balancer hostname. CDN, DNS, tunnel, and hosting desks stay separate inventory surfaces.',
  },
  {
    question: 'Can staff design traffic for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not open a Load Balancer desk, an origin-pool console, or a live global L4 or L7 plane.`
      : 'Staff hours are a quoted retainer. They do not open a Load Balancer desk.',
  },
  {
    question: 'How are the adjacent CDN plans billed?',
    answer: CDN_STARTER && CDN_PRO
      ? `${CDN_STARTER.name} (${CDN_STARTER.id}) is ${paiseToRupees(CDN_STARTER.price_monthly_paise)} per month. ${CDN_PRO.name} (${CDN_PRO.id}) is ${paiseToRupees(CDN_PRO.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} Those SKUs sell CDN policy inventory. They are not a Load Balancer product.`
      : `CDN prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a Load Balancer SKU.`,
  },
  {
    question: 'Is there a published failover SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a failover time, a health-check interval, a request-per-second figure, or a load-balancer SLA. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a load-balancer guarantee.`
      : 'This landing does not publish a failover time or a load-balancer SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for traffic work that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultLoadBalancerPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Load Balancer"
        eyebrowIcon="globe"
        title={
          <>
            No load-balancer SKU.{' '}
            <span className="text-signal">Hosting, CDN policy, and support are the shipped paths.</span>
          </>
        }
        description="VaultHost does not sell a Load Balancer catalog product and does not run a live global L4 or L7 plane. CDN plans store one origin URL and cache TTL as inventory. Hosting SKUs deliver credentials for a server you operate. This website’s reverse proxy and API gateway keep the control plane reachable. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/cdn/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            CDN policy landing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/vps/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Hosting inventory
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Load Balancer plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">One origin</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">CDN desk stores a single origin URL</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Adapter later</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No live origin pool or failover published</div>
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
                What ships for Load Balancer today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in Load Balancer desk, no balancer SKU, and no published origin-pool
                hostname. This landing maps the paths that do exist: CDN policy inventory, hosting
                after credentials, tunnel and DNS records, the operator proxy for this website,
                portal support, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Network className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Globe className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Globe className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 6 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 7 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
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
              CDN desk: one origin on a policy row
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The customer desk is at /portal/cloud/cdn. The API is /api/cloud/cdn. Both stay
              scoped to the signed-in account. There is no /portal Load Balancer desk on the cloud hub.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {CDN_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no Load Balancer plan id. Do not check out a balancer SKU that is not published.</li>
                <li>If you need a server, buy a hosting plan in INR and wait for staff credentials.</li>
                <li>If you need to store cache policy, buy a CDN plan and open the CDN desk after sign-in.</li>
                <li>Save one origin URL, optional domain, and TTL. Read adapter status on the desk.</li>
                <li>Do not treat a saved origin as a live pool, health-checked failover, or global steering.</li>
                <li>If a paid service is slow or unreachable, open portal support with the service id.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer.</li>
              </ol>
              <Link href="/portal/cloud/cdn/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the CDN desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Control plane and staff</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Public TLS and reverse proxy on this website terminate at the operator stack. Auth,
                REST, and storage are routed and rate-limited at the API gateway. Excess requests
                receive 429. That is operator protection for this deployment. It is not customer
                origin pooling, not a published failover clock, and not a global load balancer.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or a load-balancer datacenter.
              </p>
              <Link href="/vaulthost/status/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read platform status <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not a
              Load Balancer product. They sell CDN policy inventory, catalog compute, tunnel
              inventory, or staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {CDN_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · adjacent CDN policy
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
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  Catalog bullets are policy inventory. They are not a live load-balancer plane.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/cdn/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    CDN landing
                  </Link>
                </div>
              </PanelCard>
            ))}

            {ADJACENT_COMPUTE.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · adjacent inventory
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
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  This SKU is not a Load Balancer product and does not publish origin health checks.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={plan.category === 'tunnels' ? '/vaulthost/tunnel/' : '/vaulthost/vps/'}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    {plan.category === 'tunnels' ? 'Tunnel landing' : 'VPS landing'}
                  </Link>
                </div>
              </PanelCard>
            ))}

            {RETAINERS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(plan.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                {plan.retainer_hours_monthly ? (
                  <p className="mt-4 text-sm text-text-secondary-v4">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <p className="text-xs text-text-muted-v4 mt-4">
                  Retainer hours are staff work. They do not open a Load Balancer desk, an origin
                  pool, or a live global L4 or L7 plane.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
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
              Questions before you treat this as traffic infrastructure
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

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no Load Balancer SKU on this page. Do not check out a balancer id that is not in the registry.</li>
                  <li>If you need a server, buy a hosting plan and wait for staff credentials.</li>
                  <li>If you need to store cache policy, buy a CDN plan and open the CDN desk after sign-in.</li>
                  <li>Read adapter status on that desk before you assume a saved origin is live.</li>
                  <li>If a paid service is slow or unreachable, open portal support with the service id.</li>
                  <li>If you already have an account, keep the ticket id when you write to staff.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/cdn/" className="inline-flex items-center gap-2 text-sm text-signal">
                    CDN landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/cloud/cdn/" className="inline-flex items-center gap-2 text-sm text-signal">
                    CDN desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/vps/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VPS landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                    DNS landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/tunnel/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Tunnel landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/load-balancer-cdn-and-hosting-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How Load Balancer maps to shipped inventory <ArrowRight className="h-4 w-4" />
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
                  <li>No Load Balancer SKU, origin-pool tariff, or free balancer tier is published.</li>
                  <li>No signed-in Load Balancer desk, health-check console, or public balancer hostname.</li>
                  <li>No round-robin, weighted canary, geographic steering, least-connections, or IP-hash product.</li>
                  <li>No customer SSL offload, HTTP/2 balancer feature list, or gRPC origin pool.</li>
                  <li>No published failover time, health-check interval, or request-per-second figure.</li>
                  <li>CDN policy inventory stores one origin. It is not a live pool and not a load balancer.</li>
                  <li>Tunnel and DNS records are not multi-backend failover.</li>
                  <li>The operator proxy on this website is not a customer Load Balancer product.</li>
                  <li>A support ticket is a staff thread. It is not a traffic pipeline.</li>
                  <li>Retainers are staff hours. They do not open a Load Balancer desk.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
