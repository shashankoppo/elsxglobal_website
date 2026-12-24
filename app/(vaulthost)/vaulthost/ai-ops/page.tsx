import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  Activity,
  ArrowRight,
  Check,
  Headphones,
  Key,
  MessageSquare,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import {
  AI_KEY_PREFIX,
  AI_PORTAL_PATH,
  AI_PUBLIC_CHAT_PATH,
  AI_SESSION_API,
  MAX_AI_KEYS,
  MAX_KEY_NAME,
} from '@/lib/ai/gatewayDesk';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const AI_PLANS = getActivePlans('ai_services')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const STARTER = getPlan('ai-gateway-starter');
const PRO = getPlan('ai-gateway-pro');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');

const GATEWAY_TIERS = [
  {
    title: 'Tier 0 — reads',
    detail:
      'Status, list, and inspect verbs are classified as reads. They are audit-logged. A read is not a capacity change and not an auto-scale event.',
  },
  {
    title: 'Tier 1 — low-risk writes',
    detail:
      'Low-risk steps are audit-logged. Customer cloud desks use confirmation where the desk requires it. This landing does not publish an auto-scale replica action.',
  },
  {
    title: 'Tier 2 — medium-risk',
    detail:
      'Medium-risk steps need an admin approval or a step-up challenge before execute. Restart, scale, and deploy verbs sit in this class. They do not run from a traffic forecast.',
  },
  {
    title: 'Tier 3 — dual-control',
    detail:
      'Critical steps need two separate staff approvals. The same person cannot be both signers. Delete, destroy, and deprovision stay on this path. That is dual-control, not an unsupervised fleet.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No AI ops catalog SKU',
    detail:
      'The plan registry has no AI ops category and no AI ops plan id. Checkout rejects ids that are not in the registry. This landing does not invent a predictive-scaling tariff, a 15-minute forecast pack, or a free ops agent.',
  },
  {
    title: 'No signed-in AI ops desk',
    detail:
      'There is no portal canvas for replica forecasts, cost right-sizing, or incident RCA. The signed-in AI desk is the AI Gateway at the portal cloud AI path. That desk is keys, a live probe, and a playground.',
  },
  {
    title: 'AI Gateway is the paid AI path',
    detail: `Paid AI Gateway plans sell account keys, usage records when metered, a live adapter probe, and a session playground. Completions stay closed until that probe succeeds. Keys use the ${AI_KEY_PREFIX} prefix. The secret is shown once.`,
  },
  {
    title: 'Action Gateway is dual-control',
    detail:
      'Irreversible and destructive operations use the Action Gateway. Low-risk steps are audit-logged. Medium-risk steps need an admin approval. Critical steps need two separate admin approvals. An assistant proposal does not execute a mutation on its own.',
  },
  {
    title: 'Runtime status is a probe',
    detail:
      'The AI desk reports unconfigured, unreachable, rejected, or operational. The optional gateway URL may be unset. An unset URL keeps completions closed. A successful probe is not a GPU job queue and not an ops autopilot.',
  },
  {
    title: 'Staff hours for hands-on ops',
    detail:
      'Capacity reviews, incident follow-up, and change windows are quoted staff work on a support or DevOps retainer. Buying a retainer does not open a self-serve AI ops desk, a live GPU fleet, or an unsupervised scaling loop.',
  },
];

const DESK_FACTS = [
  {
    title: 'What the AI desk stores',
    detail: `Signed-in customers open ${AI_PORTAL_PATH}. The session API is ${AI_SESSION_API}. The desk lists keys, probe status, model ids after a successful probe, and ai_tokens usage records when they exist. Empty lists stay empty.`,
  },
  {
    title: 'Creates need a paid AI Gateway plan',
    detail:
      'Unpaid accounts cannot mint a key or send a playground completion. Sign in on the same account that holds a paid ai_services entitlement. Staff identities are a separate path.',
  },
  {
    title: 'Playground stays closed until the probe succeeds',
    detail:
      'Session playground send is available only when the adapter is operational and at least one model id is listed. Failed routes do not invent answers. The desk does not simulate a scale event or an incident RCA.',
  },
  {
    title: 'Chat path is this deployment',
    detail: `API-key callers POST ${AI_PUBLIC_CHAT_PATH} on this app. A second public AI hostname is not served. Cache savings, a token SLA, and a published ops-agent catalog are not claimed on this page.`,
  },
];

const FAQS = [
  {
    question: 'Is there a VaultHost AI Ops SKU I can buy?',
    answer:
      'No. The plan registry has no AI ops category. This landing does not sell predictive auto-scaling, an anomaly product, or a GPU ops fleet. The paid AI path is the AI Gateway desk.',
  },
  {
    question: 'What can I actually run today for AI on VaultHost?',
    answer: STARTER
      ? `Buy ${STARTER.id} or ${PRO?.id ?? 'ai-gateway-pro'}, mint a key on the portal AI desk, and send a completion only after the gateway probe is operational. That path is chat completions. It is not an infrastructure autopilot.`
      : 'Buy an AI Gateway plan from the registry, mint a key on the portal AI desk, and send a completion only after the gateway probe is operational.',
  },
  {
    question: 'Does this page ship native AI operations or auto-scaling?',
    answer:
      'No. There is no ML baselining product, no 15-minute load forecast, and no pre-provision loop. Replica and capacity changes stay on staff fulfillment, a node adapter when one is assigned, or a quoted retainer.',
  },
  {
    question: 'Can an AI agent mutate my infrastructure without a human?',
    answer:
      'No. VaultHost does not publish an unsupervised autopilot. Mutations that reach the Action Gateway stay confirmation-gated, approval-gated, or dual-controlled. Critical deletes need two distinct staff approvals.',
  },
  {
    question: 'Is the website assistant the same product as AI ops?',
    answer:
      'No. Site chat is the assistant plane. It answers product questions and portal tasks. Customer keys, playground, and usage records live on the signed-in AI desk. Assistant uptime is not an ops SLA.',
  },
  {
    question: 'How is the AI Gateway desk billed?',
    answer:
      STARTER && PRO
        ? `${STARTER.name} is ${paiseToRupees(STARTER.price_monthly_paise)} per month, or ${paiseToRupees(STARTER.price_annual_paise)} per month billed annually. ${PRO.name} is ${paiseToRupees(PRO.price_monthly_paise)} per month, or ${paiseToRupees(PRO.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE} Both SKUs are beta. Completions still need a successful probe.`
        : `AI Gateway prices come from the plan registry. ${CATALOG_TAX_NOTE} Completions still need a successful probe.`,
  },
  {
    question: 'Can staff run ops work for us?',
    answer: DEVOPS
      ? `${DEVOPS.name} (${DEVOPS.id}), ${SUPPORT_PRO?.name ?? 'the support retainer pro'}, and ${SUPPORT_STARTER?.name ?? 'the support retainer starter'} are monthly engineering retainers. Hours live on those registry rows. Buying a retainer does not open an AI ops desk, a GPU queue, or an auto-scale product.`
      : 'Hands-on ops work is a quoted retainer. It is not a self-serve AI ops desk.',
  },
  {
    question: 'Is there a published AI ops SLA or scaling clock on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a prediction window, a cost-reduction percentage, or a user-felt lag figure. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not an AI ops guarantee.`
      : 'This landing does not publish a prediction window, a cost-reduction percentage, or a user-felt lag figure. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for ops help that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted retainer is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function AIOpsPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultAI Ops"
        eyebrowIcon="server"
        title={
          <>
            No AI ops SKU.{' '}
            <span className="text-signal">Gateway keys, dual-control, and staff hours.</span>
          </>
        }
        description={`VaultHost does not sell a native AI operations product and does not run an unsupervised autopilot. Customers who need AI completions buy an AI Gateway plan, mint account keys, read a live adapter probe, and use the playground only when that probe is operational. Irreversible mutations stay on the Action Gateway. Hands-on capacity and incident work is a quoted retainer. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={STARTER ? `/vaulthost/checkout/?plan=${STARTER.id}&billing=monthly` : '/vaulthost/ai-gateway/'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Checkout AI Gateway <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/retainers/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Retainer catalog
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">AI ops plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{MAX_AI_KEYS}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">AI keys per account</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Dual-control</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Critical ops need two staff</div>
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
                What ships for AI ops today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in AI ops desk, no forecast loop, and no published scaling clock.
                This landing maps the paths that do exist: the AI Gateway desk, keys shown once,
                a live probe, Action Gateway dual-control, and staff hours for quoted work.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Terminal className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Activity className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Key className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Activity className="w-8 h-8 text-signal mb-4" /> : null}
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
              Related catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices come from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not an
              AI ops product. They are the paid AI Gateway desk and, when you need staff hours, a
              support or DevOps retainer.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {AI_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · AI Gateway desk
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
                  This SKU sells the account AI desk. It does not open an ops canvas, a GPU job
                  plane, or an auto-scale product.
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
                  Hours on this row are staff work. Buying the retainer does not open a self-serve
                  AI ops desk or an unsupervised scaling loop.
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

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Action Gateway: dual-control for irreversible ops
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The Action Gateway classifies mutations by blast radius. It is a confirmation,
              approval, and audit plane. It is not an autonomous AI fleet and it does not
              pre-scale capacity from a traffic chart.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {GATEWAY_TIERS.map((tier) => (
              <PanelCard key={tier.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{tier.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{tier.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no AI ops plan id. Do not check out an ops SKU that is not in the registry.</li>
                <li>If you need completions, order ai-gateway-starter or ai-gateway-pro and open the AI desk. {CATALOG_TAX_CARD_NOTE}.</li>
                <li>Mint a key, store the secret once, and wait for an operational probe before you send a prompt.</li>
                <li>Use the playground or the chat path on this deployment. Do not expect a second AI hostname.</li>
                <li>If you need hands-on ops, ask sales about a retainer. A ticket does not invent an auto-scale loop.</li>
              </ol>
              <Link
                href={`${AI_PORTAL_PATH}/`}
                className="text-sm text-signal inline-flex items-center gap-1 mt-4"
              >
                Open the AI desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <MessageSquare className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Website assistant is a different surface</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Site chat posts to the assistant routes on this app. That plane answers product
                questions and portal tasks. It is not sold as customer inference, and it is not
                an infrastructure operations fleet.
              </p>
              <p className="text-sm text-text-muted-v4">
                If the assistant is offline, retry or contact {CONTACT.email.support}. That
                message is not a GPU-fleet status page and not a replica forecast.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              AI Gateway desk: keys, probe, and playground
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The signed-in desk is at {AI_PORTAL_PATH}. Completions use {AI_PUBLIC_CHAT_PATH} on
              this deployment. Key names are 1–{MAX_KEY_NAME} characters. An account may keep up
              to {MAX_AI_KEYS} active keys.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {DESK_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as an ops fleet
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
                  <li>Confirm there is no AI ops SKU on this page. Do not check out an ops id that is not in the registry.</li>
                  <li>If you need completions, order ai-gateway-starter or ai-gateway-pro and open the AI desk.</li>
                  <li>Mint a key, store the secret once, and wait for an operational probe before you send a prompt.</li>
                  <li>Treat Action Gateway as dual-control for irreversible ops. Do not expect an unsupervised mutation.</li>
                  <li>If you need capacity review or incident follow-up, ask sales about a support or DevOps retainer.</li>
                  <li>Keep {CONTACT.email.support} and the service id when you open a ticket.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/ai-gateway/" className="inline-flex items-center gap-2 text-sm text-signal">
                    AI Gateway landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/inference/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Completions landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ai-pipelines/" className="inline-flex items-center gap-2 text-sm text-signal">
                    AI pipelines notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/ai-ops-is-gateway-and-dual-control/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How AI ops actually ships <ArrowRight className="h-4 w-4" />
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
                  <li>No AI ops SKU, predictive scaler, or signed-in AI ops desk is published.</li>
                  <li>No ML anomaly product, incident RCA engine, or 15-minute load forecast.</li>
                  <li>No GPU job queue, live ops fleet, or unsupervised mutation path.</li>
                  <li>Playground send stays closed when the probe fails. The desk does not simulate answers.</li>
                  <li>Cache savings, a token SLA, and a second public AI hostname are not claimed.</li>
                  <li>The optional gateway URL may be unset. An unset URL keeps completions closed.</li>
                  <li>Support and DevOps retainers are staff hours. They do not open an auto-scale loop.</li>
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
