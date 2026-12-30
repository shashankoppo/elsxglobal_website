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
  Ticket,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  DEFAULT_CACHE_TTL,
  MAX_CACHE_TTL,
  MAX_ORIGIN_URL,
  MAX_POLICY_NAME,
  MAX_POLICY_ROWS,
  MIN_CACHE_TTL,
  MIN_POLICY_NAME,
} from '@/lib/cdn/inventory';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const CDN_STARTER = getPlan('cdn-starter');
const CDN_PRO = getPlan('cdn-pro');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');
const OFFICES = listOffices();
const CDN_PLANS = [CDN_STARTER, CDN_PRO].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const DESK_FACTS = [
  {
    title: 'Signed-in CDN desk and API',
    detail:
      'GET and POST /api/cloud/cdn require a signed-in session. After sign-in, /portal/cloud/cdn lists this account’s policies. Anonymous visitors cannot read or write policy. Empty lists stay empty. A failed load is not a live cache with a zero hit rate.',
  },
  {
    title: 'Origin, domain, and TTL stored as inventory',
    detail: `A policy records a name of ${MIN_POLICY_NAME}–${MAX_POLICY_NAME} characters, an optional hostname, an optional http or https origin URL up to ${MAX_ORIGIN_URL} characters, and a cache TTL between ${MIN_CACHE_TTL} and ${MAX_CACHE_TTL} seconds. The default TTL is ${DEFAULT_CACHE_TTL} seconds. Saving a row does not push to a live CDN, publish a cache hit rate, or draw a PoP map. The desk reports adapter status later until the edge-cdn connector leaves later.`,
  },
  {
    title: `Desk reads return at most ${MAX_POLICY_ROWS} policy rows`,
    detail: `GET /api/cloud/cdn lists at most ${MAX_POLICY_ROWS} policy rows for the signed-in account. Names are unique on that account. That cap is a desk read size. It is not a cache-object budget, a published bandwidth ceiling, or an origin-count proof from a catalog bullet.`,
  },
  {
    title: 'Hit rates, PoPs, and bandwidth stay unpublished',
    detail:
      'Policy rows return cache hit rate, PoP coverage, and bandwidth as unpublished. /c/<policy>/ caches the stored origin on this deployment. Purge drops that in-process cache. Analytics, metrics, push, and deploy still report that a live adapter is not attached. This landing does not invent a cache-hit percentage, a latency figure, or a PoP count.',
  },
  {
    title: 'Create checks entitlement',
    detail:
      'Recording a new policy requires a signed-in account. Create checks entitlement before a row is stored. A 402 response points you to the CDN pricing category. Checkout for cdn-starter and cdn-pro is INR plus GST and asks you to confirm beta scope. A saved policy is still inventory, not a live edge push.',
  },
  {
    title: 'Action Gateway on mutations',
    detail:
      'Create, update, and delete go through Action Gateway. Create asks for confirmation. Update asks for a step-up when the classifier requires it. Delete is a critical dual-control verb. A saved confirmation does not attach a live CDN adapter.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'Two catalog SKUs: cdn-starter and cdn-pro',
    detail:
      CDN_STARTER && CDN_PRO
        ? `${CDN_STARTER.name} (${CDN_STARTER.id}) and ${CDN_PRO.name} (${CDN_PRO.id}) are the CDN plans in the registry. Catalog bullets name a policy console, origin and domain records, cache TTL, and staff or adapter push labels. A live global CDN, a counted PoP fleet, and cache-hit rates are not published.`
        : 'The plan registry publishes CDN plans. A live global CDN is not published.',
  },
  {
    title: 'Stored fields, not a live cache fleet',
    detail:
      'Customers can store origin, domain, and TTL intent. Inventory status on the desk is draft or disabled after an edit. Runtime status stays Adapter not attached. A stored TTL is not a measured cache lifetime on a live edge.',
  },
  {
    title: 'Catalog origin bullets are labels',
    detail:
      'Starter catalog copy names one origin or domain. Pro catalog copy names five origins and custom cache keys as manual work. The desk stores one origin URL per policy row. It does not health-check that origin, pool several backends, or enforce a published origin-count SKU cap. Custom cache keys are not a desk field.',
  },
  {
    title: 'Staff inventory desk',
    detail:
      'Staff open /admin/cdn to list stored customer policies. Cache hit rates and PoP maps stay unpublished on that desk as well. Staff inventory is not a live CDN fleet and not a 24/7 operations floor.',
  },
  {
    title: 'Support tickets for traffic questions',
    detail:
      'Signed-in customers open /portal/support when a paid service is slow or unreachable. A ticket does not mint a CDN adapter, a published hit rate, or a PoP map. Incident posture lives on the DDoS landing.',
  },
  {
    title: 'No live global CDN adapter',
    detail:
      'The edge-cdn connector status is later. This platform does not publish a live global CDN, an image optimizer, or a counted PoP fleet. The claims registry records edge footprint as Regional. Custom cache work is a quoted retainer, not a third catalog CDN SKU.',
  },
];

const FAQS = [
  {
    question: 'What does VaultCDN sell today?',
    answer:
      CDN_STARTER && CDN_PRO
        ? `${CDN_STARTER.name} (${CDN_STARTER.id}) and ${CDN_PRO.name} (${CDN_PRO.id}) sell cache policy inventory. You sign in, open /portal/cloud/cdn, and store origin, domain, and TTL. Saving a policy does not attach a live CDN until the adapter is real.`
        : 'CDN plans sell policy inventory. A live global CDN is not published.',
  },
  {
    question: 'Is there a free CDN tier or a third CDN SKU?',
    answer:
      'No. The plan registry publishes cdn-starter and cdn-pro only. Checkout rejects ids that are not in the registry. Free CDN SKUs were retired. This landing does not invent a free edge pack or a third CDN SKU.',
  },
  {
    question: 'Does a stored TTL put my site on a global edge fleet?',
    answer:
      'No. Origin, domain, and TTL are stored intent. The desk reports adapter status later. Cache hit rates and a PoP map stay unpublished. Analytics and purge actions return that a live CDN adapter is not attached.',
  },
  {
    question: 'Which policy fields can I store?',
    answer: `A policy stores a name of ${MIN_POLICY_NAME} to ${MAX_POLICY_NAME} characters, an optional hostname such as cdn.example.com, an optional origin URL up to ${MAX_ORIGIN_URL} characters, and a cache TTL between ${MIN_CACHE_TTL} and ${MAX_CACHE_TTL} seconds. The default TTL is ${DEFAULT_CACHE_TTL} seconds. An edit can set inventory status to draft or disabled. Names are unique on the signed-in account.`,
  },
  {
    question: 'Does Pro attach five live origins or custom cache keys?',
    answer:
      'No. Catalog bullets are labels. The desk stores one origin URL per policy row. Custom cache keys are not a desk field. Saving an origin does not health-check backends or fail traffic over.',
  },
  {
    question: 'Can staff see my CDN policies?',
    answer:
      'Staff can list stored customer policies on /admin/cdn. That desk is inventory. It does not publish cache hit rates, a PoP map, or a live edge push. A staff list is not a 24/7 operations floor.',
  },
  {
    question: 'How are the CDN plans billed?',
    answer:
      CDN_STARTER && CDN_PRO
        ? `${CDN_STARTER.name} (${CDN_STARTER.id}) is ${paiseToRupees(CDN_STARTER.price_monthly_paise)} per month. ${CDN_PRO.name} (${CDN_PRO.id}) is ${paiseToRupees(CDN_PRO.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} Checkout asks you to confirm beta scope. PCI-DSS compliant payment processing via Razorpay. Those SKUs sell policy inventory. They are not a live CDN fleet.`
        : `CDN prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    question: 'Is there a published CDN SLA, hit rate, or PoP count on this page?',
    answer:
      UPTIME_CLAIM && EDGE_CLAIM
        ? `This landing does not publish a cache-hit rate, a latency figure, a bandwidth-savings percentage, or a PoP count. ${EDGE_CLAIM.label} in the claims registry is ${renderClaimValue('edge_locations')} with status ${EDGE_CLAIM.status}. ${UPTIME_CLAIM.label} is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a CDN guarantee.`
        : 'This landing does not publish a cache-hit rate or a PoP count. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for cache work that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultCdnPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultCDN"
        eyebrowIcon="globe"
        title={
          <>
            Cache policy inventory.{' '}
            <span className="text-signal">A live global CDN is not published.</span>
          </>
        }
        description="VaultCDN stores origin, domain, and cache TTL on a signed-in VaultHost account. Catalog SKUs are cdn-starter and cdn-pro from the plan registry. Cache hit rates, a PoP map, and a live global CDN stay unpublished until the adapter is real. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=cdn-starter&billing=monthly"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Start with CDN Starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/cloud/cdn/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open the CDN desk
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">2 SKUs</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">cdn-starter and cdn-pro</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Policy</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Origin, domain, and TTL, stored</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Adapter later</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No live global CDN published</div>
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
                What ships for VaultCDN today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The signed-in desk is /portal/cloud/cdn. The API is /api/cloud/cdn. Both stay scoped
                to the account. Stored policy is not a live global CDN.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Globe className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Globe className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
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
              Customer desk: policy inventory, not a live cache fleet
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read adapter status on the desk before you treat a saved policy as a live CDN. WAF
              policy lives on a separate desk. Images are not a catalog CDN optimizer.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {DESK_FACTS.map((item) => (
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
                <li>Confirm cdn-starter or cdn-pro is the CDN plan id. Do not check out a CDN SKU that is not published.</li>
                <li>Buy the plan in INR. {CATALOG_TAX_CARD_NOTE}. Confirm beta scope. Complete payment through Razorpay checkout.</li>
                <li>Sign in and open /portal/cloud/cdn. Create a policy with optional domain, optional origin URL, and cache TTL.</li>
                <li>Read adapter status on the desk. Do not treat a saved TTL as a live cache, a published hit rate, or a PoP map.</li>
                <li>If a paid service is slow or unreachable, open portal support with the service id.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent a hit rate.</li>
              </ol>
              <Link href="/portal/cloud/cdn/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the CDN desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Control plane and staff</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Auth, REST, and storage on this website are rate-limited at the API gateway. Excess
                requests receive 429. That is operator protection for this deployment. It is not a
                customer-site CDN, not a published hit-rate graph, and not a PoP map.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                India GA checkout ids are pune, mumbai, and delhi. This landing does not claim a
                facility tier or a CDN datacenter fleet.
                {EDGE_CLAIM
                  ? ` The claims registry records ${EDGE_CLAIM.label.toLowerCase()} as ${renderClaimValue('edge_locations')} (${EDGE_CLAIM.status}).`
                  : ''}
              </p>
              <Link href="/vaulthost/edge/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read the Edge hub <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Catalog rows from the plan registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} CDN SKUs sell
              policy inventory. Retainers sell staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {CDN_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · CDN policy inventory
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
                  Catalog bullets are policy inventory labels. They are not a live global CDN.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/cloud/cdn/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    CDN desk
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
                  Retainer hours are staff work. They do not attach a live CDN adapter or publish
                  cache hit rates.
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
              Questions before you treat this as a live global CDN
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
                  <li>Confirm cdn-starter or cdn-pro is the CDN plan on this page. Do not check out an id that is not in the registry.</li>
                  <li>Buy a CDN plan, confirm beta scope, and open the CDN desk after sign-in.</li>
                  <li>Store origin, domain, and TTL. Read adapter status before you assume a saved policy is a live cache.</li>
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
                  <Link href="/portal/cloud/cdn/" className="inline-flex items-center gap-2 text-sm text-signal">
                    CDN desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/edge/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Edge hub <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    VaultWAF inventory <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/images/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Images honesty <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/cdn-policy-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How VaultCDN stores policy <ArrowRight className="h-4 w-4" />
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
                  <li>Only cdn-starter and cdn-pro are published. There is no free CDN tier and no third CDN pack.</li>
                  <li>No live global CDN adapter, counted PoP fleet, or image optimizer.</li>
                  <li>No published cache-hit rate, latency figure, bandwidth-savings percentage, or PoP map.</li>
                  <li>Stored TTL is used by /c/&lt;policy&gt;/ on this deployment. Saving a policy does not push content to a global edge.</li>
                  <li>Catalog origin counts and custom cache-key bullets are labels, not desk-enforced fleet caps.</li>
                  <li>Control-plane rate limits on this website are not a customer-site CDN.</li>
                  <li>A support ticket is a staff thread. It is not a CDN pipeline.</li>
                  <li>Retainers are staff hours. They do not attach a live adapter.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
