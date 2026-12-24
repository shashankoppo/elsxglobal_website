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
  Workflow,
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
const UPTIME_CLAIM = getClaim('uptime_sla');

const ADAPTER_STATES = [
  {
    title: 'Unconfigured',
    detail:
      'The optional gateway URL and key are unset. Completions stay closed. The playground does not simulate a model answer, a cache hit, or a pipeline run.',
  },
  {
    title: 'Unreachable',
    detail:
      'A gateway URL is set, but the health probe failed. Completions stay closed. This is a live probe result, not a provider status page and not a pipeline monitor.',
  },
  {
    title: 'Rejected',
    detail:
      'The gateway answered, but /models did not succeed with the operator credentials. Completions stay closed until that probe passes.',
  },
  {
    title: 'Operational',
    detail:
      'The probe listed model ids from the configured gateway. The desk shows those ids. An empty list stays empty. Playground send still needs at least one listed model.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No AI pipeline catalog SKU',
    detail:
      'The plan registry has no pipeline category and no pipeline plan id. Checkout rejects ids that are not in the registry. This landing does not invent a free pipeline tier, a run tariff, or a visual-builder price.',
  },
  {
    title: 'No signed-in pipeline desk',
    detail:
      'There is no portal canvas, no node library, and no stored pipeline graph. The only signed-in AI desk is the AI Gateway at the portal cloud AI path. Creating a pipeline record is not an available action.',
  },
  {
    title: 'AI Gateway desk is the shipped product',
    detail:
      'Paid AI Gateway plans sell account keys, usage records when metered, a live adapter probe, and a session playground. Completions stay closed until that probe succeeds. That desk is keys and chat, not a workflow orchestrator.',
  },
  {
    title: 'Keys shown once',
    detail: `Minted secrets use the ${AI_KEY_PREFIX} prefix. The full secret is shown once at create. Later lists show a prefix only. An account may keep up to ${MAX_AI_KEYS} active keys. Key names are 1–${MAX_KEY_NAME} characters.`,
  },
  {
    title: 'Runtime status is a probe',
    detail:
      'The desk reports unconfigured, unreachable, rejected, or operational. LiteLLM is optional and is not in the default stack. An unset gateway URL keeps completions closed. A successful probe is not a GPU job queue.',
  },
  {
    title: 'Staff hours for custom orchestration',
    detail:
      'If you need a quoted document, support, or enrichment workflow, sales can scope staff hours on a support retainer. Buying a retainer does not open a self-serve pipeline desk or a counted node catalog.',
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
      'Session playground send is available only when the adapter is operational and at least one model id is listed. Failed routes do not invent answers. The desk does not run a client-side simulator.',
  },
  {
    title: 'Chat path is this deployment',
    detail: `API-key callers POST ${AI_PUBLIC_CHAT_PATH} on this app. A second public AI hostname is not served. Cache savings, a token SLA, and a published multi-provider catalog are not claimed on this page.`,
  },
];

const FAQS = [
  {
    question: 'Is there a VaultHost AI Pipelines SKU I can buy?',
    answer:
      'No. The plan registry has no pipeline category. This landing does not sell a visual builder, a node catalog, a run tariff, or a free pipeline tier. The paid AI path is the AI Gateway desk.',
  },
  {
    question: 'What can I actually run today for AI on VaultHost?',
    answer: STARTER
      ? `Buy ${STARTER.id} or ${PRO?.id ?? 'ai-gateway-pro'}, mint a key on the portal AI desk, and send a completion only after the gateway probe is operational. That path is chat completions. It is not a pipeline orchestrator.`
      : 'Buy an AI Gateway plan from the registry, mint a key on the portal AI desk, and send a completion only after the gateway probe is operational.',
  },
  {
    question: 'Does this page ship a drag-and-drop workflow builder?',
    answer:
      'No. There is no canvas, no 50-node library, and no one-click template deploy. Document, support, image, and enrichment templates on older marketing copy were not a shipped product.',
  },
  {
    question: 'When does a minted key return a completion?',
    answer:
      'After a paid AI Gateway entitlement, a stored key, and a successful gateway probe. If the adapter is unconfigured, unreachable, or rejected, completions stay closed. Failed routes do not invent answers.',
  },
  {
    question: 'Is the website assistant the same product?',
    answer:
      'No. Site chat is the assistant plane. Customer keys, playground, and usage records live on the signed-in AI desk. Assistant uptime is not a pipeline SLA and is not a completion SLA.',
  },
  {
    question: 'How is the AI Gateway desk billed?',
    answer:
      STARTER && PRO
        ? `${STARTER.name} is ${paiseToRupees(STARTER.price_monthly_paise)} per month, or ${paiseToRupees(STARTER.price_annual_paise)} per month billed annually. ${PRO.name} is ${paiseToRupees(PRO.price_monthly_paise)} per month, or ${paiseToRupees(PRO.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE} Both SKUs are beta. Completions still need a successful probe.`
        : `AI Gateway prices come from the plan registry. ${CATALOG_TAX_NOTE} Completions still need a successful probe.`,
  },
  {
    question: 'Can staff build a custom workflow for us?',
    answer: SUPPORT_PRO
      ? `${SUPPORT_PRO.name} (${SUPPORT_PRO.id}) and ${SUPPORT_STARTER?.name ?? 'the support retainer starter'} are monthly engineering retainers. Hours and response labels live on those registry rows. Buying a retainer does not open a pipeline desk, a GPU queue, or a cache product.`
      : 'Custom workflow work is a quoted retainer. It is not a self-serve pipeline desk.',
  },
  {
    question: 'Is there a published pipeline SLA or run clock on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a pipeline duration, a run count, or a cache-hit rate. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a pipeline guarantee.`
      : 'This landing does not publish a pipeline duration, a run count, or a cache-hit rate. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for a workflow that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted workflow or retainer is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function AIPipelinesPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultAI Pipelines"
        eyebrowIcon="server"
        title={
          <>
            No AI pipeline SKU.{' '}
            <span className="text-signal">Keys, probe, and playground on the AI Gateway desk.</span>
          </>
        }
        description={`VaultHost does not sell a visual pipeline builder and does not run a workflow orchestrator. Customers who need AI completions buy an AI Gateway plan, mint account keys, read a live adapter probe, and use the playground only when that probe is operational. Custom orchestration is a quoted retainer. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={STARTER ? `/vaulthost/checkout/?plan=${STARTER.id}&billing=monthly` : '/vaulthost/ai-gateway/'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Checkout AI Gateway <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/ai-gateway/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            AI Gateway landing
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Pipeline plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{MAX_AI_KEYS}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">AI keys per account</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Probe</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Runtime is live or closed</div>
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
                What ships for AI pipelines today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in pipeline desk, no node catalog, and no published run clock.
                This landing maps the paths that do exist: the AI Gateway desk, keys shown once,
                a live probe, a closed playground when the gateway is unset, and staff hours for
                quoted work.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Workflow className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Terminal className="w-8 h-8 text-signal mb-4" /> : null}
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
              Prices and feature bullets are read from the plan registry. {CATALOG_TAX_NOTE} These
              SKUs are not a pipeline product. They are the paid AI Gateway desk and, when you
              need staff hours, a support retainer.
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
                  This SKU sells the account AI desk. It does not open a pipeline canvas, a GPU
                  job plane, or a cache-savings product.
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

            {SUPPORT_PRO ? (
              <PanelCard className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {SUPPORT_PRO.id} · {SUPPORT_PRO.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{SUPPORT_PRO.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{SUPPORT_PRO.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(SUPPORT_PRO.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                <ul className="mt-6 space-y-2">
                  {SUPPORT_PRO.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  Hours and response labels on this row are staff work. Buying the retainer does
                  not open a self-serve pipeline desk.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${SUPPORT_PRO.id}&billing=monthly`}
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
            ) : null}

            {SUPPORT_STARTER ? (
              <PanelCard className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {SUPPORT_STARTER.id} · {SUPPORT_STARTER.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{SUPPORT_STARTER.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{SUPPORT_STARTER.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(SUPPORT_STARTER.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                <ul className="mt-6 space-y-2">
                  {SUPPORT_STARTER.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  Smaller monthly capacity for quoted workflow help. It is still staff hours, not
                  a pipeline product.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${SUPPORT_STARTER.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/contact/?intent=quote&product=ai-pipelines"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Ask sales
                  </Link>
                </div>
              </PanelCard>
            ) : null}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              AI Gateway desk: keys, probe, and playground
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The signed-in desk is at {AI_PORTAL_PATH}. Completions use {AI_PUBLIC_CHAT_PATH} on
              this deployment. Both treat the live probe as the source of truth for runtime.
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Checkout an AI Gateway plan in INR plus GST after you confirm beta scope. {CATALOG_TAX_CARD_NOTE}.</li>
                <li>Open the portal AI desk and mint a key. Store the secret immediately.</li>
                <li>Confirm the probe is operational and copy a model id from the live list.</li>
                <li>Use the session playground or POST the chat path on this deployment.</li>
                <li>If the probe stays closed, open Portal Support. A ticket does not invent a completion.</li>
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
                a pipeline orchestrator.
              </p>
              <p className="text-sm text-text-muted-v4">
                If the assistant is offline, retry or contact {CONTACT.email.support}. That
                message is not a GPU-fleet status page.
              </p>
            </PanelCard>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {ADAPTER_STATES.map((state) => (
              <PanelCard key={state.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{state.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{state.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a pipeline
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
                  <li>Confirm there is no AI pipeline SKU on this page. Do not check out a pipeline id that is not in the registry.</li>
                  <li>If you need completions, order ai-gateway-starter or ai-gateway-pro and open the AI desk.</li>
                  <li>Mint a key, store the secret once, and wait for an operational probe before you send a prompt.</li>
                  <li>Use the playground or the chat path on this deployment. Do not expect a second AI hostname.</li>
                  <li>If you need a custom workflow, ask sales about a support retainer or a quoted setup.</li>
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
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/open-ai-gateway-desk/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How to open the AI desk <ArrowRight className="h-4 w-4" />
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
                  <li>No AI pipeline SKU, visual builder, or signed-in pipeline desk is published.</li>
                  <li>No node library, cron trigger catalog, or one-click template deploy.</li>
                  <li>No GPU job queue, batch plane, or published pipeline run clock.</li>
                  <li>Playground send stays closed when the probe fails. The desk does not simulate answers.</li>
                  <li>Cache savings, a token SLA, and a second public AI hostname are not claimed.</li>
                  <li>LiteLLM is optional. An unset gateway URL keeps completions closed.</li>
                  <li>Support retainers are staff hours. They do not open a pipeline canvas.</li>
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
