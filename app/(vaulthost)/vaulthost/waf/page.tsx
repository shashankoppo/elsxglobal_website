import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Headphones,
  Lock,
  Shield,
  ShieldCheck,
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
import {
  MAX_POLICY_NAME,
  MAX_POLICY_ROWS,
  MIN_POLICY_NAME,
} from '@/lib/waf/inventory';

const WAF_STARTER = getPlan('waf-starter');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const WAF_PLANS = [WAF_STARTER].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const DESK_FACTS = [
  {
    title: 'Signed-in WAF desk and API',
    detail:
      'GET and POST /api/cloud/waf require a signed-in session. After sign-in, /portal/cloud/waf lists this account’s policies. Anonymous visitors cannot read or write policy. Empty lists stay empty. A failed load is not a live WAF with zero blocked attacks.',
  },
  {
    title: 'Detect or block, stored as inventory',
    detail:
      'A policy records a name, detect or block mode, owasp_core ruleset metadata, and an optional hostname. Active policies inspect public /c/ and /w/ requests on this deployment. Hits and blocked-attack counts stay unpublished. The desk reports adapter status later until the edge-waf connector leaves later.',
  },
  {
    title: `Up to ${MAX_POLICY_ROWS} policy rows`,
    detail: `The desk stores at most ${MAX_POLICY_ROWS} policy rows for the signed-in account. Names must be ${MIN_POLICY_NAME}–${MAX_POLICY_NAME} characters. That cap is inventory size. It is not a rule-hit budget, a signature count, or a published traffic ceiling.`,
  },
  {
    title: 'Hits and blocked counts stay unpublished',
    detail:
      'Policy rows return hits and blocked as unpublished. Analytics, metrics, hits, and attacks queries on the WAF API return that a live adapter is not attached. Push, deploy, and enforce actions return the same refusal. This landing does not invent a detection accuracy, a false-positive rate, or a signature count.',
  },
  {
    title: 'Create needs a paid WAF plan',
    detail:
      'Recording a new policy requires a signed-in account. Create checks entitlement before a row is stored. Checkout for waf-starter is INR plus GST. A saved policy is still inventory, not live enforcement.',
  },
  {
    title: 'Action Gateway on mutations',
    detail:
      'Create, update, and delete go through Action Gateway. Create asks for confirmation. Update asks for a step-up when the classifier requires it. Delete is a critical dual-control verb. A saved confirmation does not attach live enforcement.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'One catalog SKU: waf-starter',
    detail: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) is the only WAF plan in the registry. Catalog bullets are a policy console, OWASP Core ruleset metadata, detect or block mode, and a mirror to the security-rules table. Live blocking and a managed WAF fleet are not published.`
      : 'The plan registry publishes one WAF SKU. Live blocking is not published.',
  },
  {
    title: 'Stored fields, not live signatures',
    detail:
      'Customers can store detect or block intent and owasp_core metadata. New policies are stored active and inspect public /c/ and /w/ requests on this deployment. The edge-waf adapter is still later. Rule hits and blocked-attack counts stay unpublished. This is not a managed WAF fleet.',
  },
  {
    title: 'Security-rules mirror is inventory',
    detail:
      'Saving a policy can mirror a labeled row into the account security-rules table. That mirror is an account record. It is not live edge enforcement, not a published hit counter, and not a staff fleet console.',
  },
  {
    title: 'Staff inventory desk',
    detail:
      'Staff open /admin/waf to list stored customer policies. Hits and blocked counts stay unpublished on that desk as well. Staff inventory is not a live WAF fleet and not a 24/7 operations floor.',
  },
  {
    title: 'Support tickets for traffic questions',
    detail:
      'Signed-in customers open /portal/support when a paid service is slow or unreachable. A ticket does not mint a WAF adapter, a published block rate, or a scrubbing centre. Incident posture lives on the DDoS landing.',
  },
  {
    title: 'No live global WAF adapter',
    detail:
      'The edge-waf connector status is later. This platform does not publish a managed WAF fleet, a scrubbing network, or live rule hits. Custom filtering work is a quoted retainer, not a second catalog WAF SKU.',
  },
];

const FAQS = [
  {
    question: 'What does VaultWAF sell today?',
    answer: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) sells WAF policy inventory. You sign in, open /portal/cloud/waf, and store detect or block intent. Saving a policy does not attach live blocking until the adapter is real.`
      : 'WAF plans sell policy inventory. Live blocking is not published.',
  },
  {
    question: 'Is there more than one WAF SKU?',
    answer:
      'No. The plan registry publishes waf-starter only. Checkout rejects ids that are not in the registry. This landing does not invent a Pro WAF pack, a free WAF tier, or a managed scrubbing SKU.',
  },
  {
    question: 'Does detect or block mode stop traffic today?',
    answer:
      'Active policies inspect public /c/ and /w/ requests on this deployment. Block mode returns 403 on a match. Hits and blocked counts stay unpublished. Analytics and enforce actions still return that a live WAF adapter is not attached.',
  },
  {
    question: 'Which policy fields can I store?',
    answer: `A policy stores a name of ${MIN_POLICY_NAME} to ${MAX_POLICY_NAME} characters, detect or block mode, owasp_core ruleset metadata, and an optional hostname such as app.example.com. Create stores the policy as active. An edit can set inventory status to active, draft, or disabled. Names are unique on the signed-in account.`,
  },
  {
    question: 'Is OWASP Core a live ruleset on this product?',
    answer:
      'No. owasp_core is stored ruleset metadata. The desk shows that label. It does not publish a live signature count, a rule-hit graph, or a managed OWASP engine in front of customer sites.',
  },
  {
    question: 'Can staff see my WAF policies?',
    answer:
      'Staff can list stored customer policies on /admin/waf. That desk is inventory. It does not publish hits, blocked-attack counts, or live enforcement. A staff list is not a 24/7 SOC.',
  },
  {
    question: 'How is the WAF plan billed?',
    answer: WAF_STARTER
      ? `${WAF_STARTER.name} (${WAF_STARTER.id}) is ${paiseToRupees(WAF_STARTER.price_monthly_paise)} per month. ${CATALOG_TAX_NOTE} PCI-DSS compliant payment processing via Razorpay. That SKU sells policy inventory. It is not a live WAF fleet.`
      : `WAF prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    question: 'Is there a published WAF SLA or block rate on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a detection accuracy, a false-positive rate, a mitigation time, or a WAF availability figure. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a WAF guarantee.`
      : 'This landing does not publish a detection accuracy or a WAF SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for filtering that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultWafPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultWAF"
        eyebrowIcon="shield"
        title={
          <>
            Policy inventory.{' '}
            <span className="text-signal">Live blocking is not published.</span>
          </>
        }
        description="VaultWAF stores detect or block policy on a signed-in VaultHost account. The catalog SKU is waf-starter from the plan registry. Hits, blocked-attack counts, and a managed WAF fleet stay unpublished until the adapter is real. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=waf-starter&billing=monthly"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Start with WAF Starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/cloud/waf/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Open the WAF desk
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">1 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">waf-starter in the plan registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Policy</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Detect or block intent, stored</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Adapter later</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No live WAF enforcement published</div>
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
                What ships for VaultWAF today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The signed-in desk is /portal/cloud/waf. The API is /api/cloud/waf. Both stay scoped
                to the account. Stored policy is not a live WAF fleet.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Shield className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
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
              Customer desk: policy inventory, not live enforcement
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Read adapter status on the desk before you treat a saved policy as live. CDN policy
              lives on a separate desk. Bot Management is not a catalog product.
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
                <li>Confirm waf-starter is the WAF plan id. Do not check out a WAF SKU that is not published.</li>
                <li>Buy the plan in INR. {CATALOG_TAX_CARD_NOTE}. Complete payment through Razorpay checkout.</li>
                <li>Sign in and open /portal/cloud/waf. Create a policy with detect or block mode and optional hostname.</li>
                <li>Read adapter status on the desk. Do not treat a saved policy as live blocking or a published hit count.</li>
                <li>If a paid service is slow or unreachable, open portal support with the service id.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent a block rate.</li>
              </ol>
              <Link href="/portal/cloud/waf/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the WAF desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Control plane and staff</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Auth, REST, and storage on this website are rate-limited at the API gateway. Excess
                requests receive 429. That is operator protection for this deployment. It is not
                customer-site WAF enforcement, not a published attack graph, and not a scrubbing network.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or a WAF datacenter.
              </p>
              <Link href="/vaulthost/ddos/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read availability posture <ArrowRight className="h-3.5 w-3.5" />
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
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} The WAF SKU sells
              policy inventory. Retainers sell staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {WAF_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · WAF policy inventory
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
                  Catalog bullets are policy inventory. They are not a live WAF fleet.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/portal/cloud/waf/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    WAF desk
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
                  Retainer hours are staff work. They do not attach a live WAF adapter or publish
                  blocked-attack counts.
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
              Questions before you treat this as a live WAF fleet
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
                  <li>Confirm waf-starter is the only WAF plan on this page. Do not check out an id that is not in the registry.</li>
                  <li>Buy the WAF plan and open the WAF desk after sign-in.</li>
                  <li>Store detect or block intent. Read adapter status before you assume a saved policy is live.</li>
                  <li>If a paid service is under suspicious traffic, open portal support with the service id.</li>
                  <li>If you already have an account, keep the ticket id when you write to staff.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/cloud/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                    WAF desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ddos/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Availability posture <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/bot-management/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Bot Management honesty <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/zero-trust/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Session and org IAM <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/waf-policy-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How VaultWAF stores policy <ArrowRight className="h-4 w-4" />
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
                  <li>Only waf-starter is published. There is no free WAF tier and no Pro WAF pack.</li>
                  <li>No live global WAF adapter, managed fleet, or scrubbing network.</li>
                  <li>No published rule hits, blocked-attack counts, request volume, or detection accuracy.</li>
                  <li>owasp_core is stored metadata. It is not a live signature engine.</li>
                  <li>Detect or block is stored intent. Saving a policy does not stop traffic.</li>
                  <li>Control-plane rate limits on this website are not customer-site WAF.</li>
                  <li>A support ticket is a staff thread. It is not a WAF pipeline.</li>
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
