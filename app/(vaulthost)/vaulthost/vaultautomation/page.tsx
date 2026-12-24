import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Headphones,
  Inbox,
  ShieldCheck,
  Ticket,
  Workflow,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const QUEUES_PLAN = getPlan('queues-starter');
const PAGES_PLAN = getPlan('pages-starter');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const ADJACENT_PLANS = [QUEUES_PLAN, PAGES_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const GATEWAY_TIERS = [
  {
    title: 'Tier 0 — reads',
    detail:
      'Status, list, and inspect verbs are classified as reads. They are audit-logged. A read is not a workflow run and not an unsupervised mutation.',
  },
  {
    title: 'Tier 1 — low-risk writes',
    detail:
      'A small allowlist of writes is auto-executed and audit-logged. Ticket, lead, and memory writes sit in that class. A create is not a dual-control delete, and it is not a visual canvas save.',
  },
  {
    title: 'Tier 2 — medium-risk',
    detail:
      'Medium-risk steps need an admin approval or a step-up challenge before execute. Restart, scale, and deploy verbs sit in this class. They do not run from a marketing workflow template.',
  },
  {
    title: 'Tier 3 — dual-control',
    detail:
      'Critical steps need two separate staff approvals. The same person cannot be both signers. Delete, destroy, and deprovision stay on this path. That is dual-control, not unsupervised automation.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No VaultAutomation catalog SKU',
    detail:
      'The plan registry has no automation category and no VaultAutomation plan id. Checkout rejects ids that are not in the registry. This landing does not invent an execution tariff, a free workflow tier, or a dedicated worker price.',
  },
  {
    title: 'No signed-in workflow desk',
    detail:
      'The portal cloud hub lists storage, databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, onion mappings, and the AI Gateway. There is no VaultAutomation desk, no node library, and no visual canvas on that hub.',
  },
  {
    title: 'Action Gateway is dual-control',
    detail:
      'Irreversible and destructive operations use the Action Gateway. Low-risk steps are audit-logged. Medium-risk steps need an admin approval. Critical steps need two separate staff approvals. An assistant proposal does not execute a mutation on its own.',
  },
  {
    title: 'Queues desk stores inventory',
    detail: QUEUES_PLAN
      ? `${QUEUES_PLAN.name} (${QUEUES_PLAN.id}) sells queue inventory on the signed-in account. The desk stores a name, a length limit, and an optional failed-queue name. Publish, consume, and purge stay unavailable until a broker is attached. A live broker is not claimed.`
      : 'The queues desk stores inventory for the signed-in account. A live broker is not claimed.',
  },
  {
    title: 'Pages and CI/CD stay inventory',
    detail:
      'VaultHost does not sell a CI/CD SKU and does not run a public builder fleet. Pages inventory stores an HTTPS git remote. A deploy request writes a queued row. That path is documented on the CI/CD and VaultGit landings. It is not a workflow canvas.',
  },
  {
    title: 'Staff hours for quoted work',
    detail:
      'Custom operational work is a quoted retainer. Buying a retainer does not open a VaultAutomation desk, a live automation fleet, or an unsupervised mutation path.',
  },
];

const DESK_FACTS = [
  {
    title: 'Cloud hub has no automation desk',
    detail:
      'Signed-in customers open /portal/cloud. That hub loads the shipped inventory desks. VaultAutomation is not one of those desks. There is no /portal/cloud/automation page.',
  },
  {
    title: 'Optional workflow adapter stays off this landing',
    detail:
      'A signed-in cloud route can talk to an optional workflow server. That server is not in the default stack. The route has no portal canvas. Empty lists stay empty. This page does not sell that adapter as a catalog product.',
  },
  {
    title: 'AI pipelines are a different honesty page',
    detail:
      'There is no AI pipeline SKU and no visual pipeline builder. Completions use the AI Gateway after a live probe. Read /vaulthost/ai-pipelines before you treat automation as an AI workflow product.',
  },
  {
    title: 'Tickets are staff work, not a run history',
    detail:
      'If you need a human for an account or a service, open /portal/support. A ticket thread is not an execution log and not a workflow debugger.',
  },
];

const FAQS = [
  {
    question: 'Is there a VaultAutomation SKU I can buy?',
    answer:
      'No. The plan registry has no automation category and no VaultAutomation plan id. This landing does not sell executions, a free workflow tier, or a dedicated worker pack. Checkout rejects ids that are not published.',
  },
  {
    question: 'Does this page ship a visual workflow canvas?',
    answer:
      'No. There is no counted node library, no counted integration catalog, and no one-click template deploy. Older marketing copy that promised a canvas was not a shipped product.',
  },
  {
    question: 'What can I actually run today for operational work?',
    answer:
      'Use Action Gateway dual-control for irreversible mutations. Open shipped inventory desks such as queues and pages when you need those records. Ask sales about a support or DevOps retainer when you need staff hours. Those paths are not a self-serve automation fleet.',
  },
  {
    question: 'Can an assistant or a workflow run mutate my account without a human?',
    answer:
      'No. VaultHost does not publish unsupervised automation. Mutations that reach the Action Gateway stay confirmation-gated, approval-gated, or dual-controlled. Critical deletes need two distinct staff approvals.',
  },
  {
    question: 'Is Action Gateway a no-code workflow product?',
    answer:
      'No. The Action Gateway classifies mutations by blast radius. It is a confirmation, approval, and audit plane. It is not a visual canvas and it does not run a customer workflow graph.',
  },
  {
    question: 'Does the queues desk replace a workflow engine?',
    answer: QUEUES_PLAN
      ? `No. ${QUEUES_PLAN.name} (${QUEUES_PLAN.id}) stores queue inventory. Broker status is reported on the desk. Publish and consume stay closed until a broker is attached. That is not a workflow product.`
      : 'No. The queues desk stores inventory. A live broker is not claimed.',
  },
  {
    question: 'Can staff build a custom workflow for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}), ${SUPPORT_PRO?.name ?? 'the support retainer pro'}, and ${SUPPORT_STARTER?.name ?? 'the support retainer starter'} are monthly engineering retainers. Hours live on those registry rows. Buying a retainer does not open a VaultAutomation desk or a live automation fleet.`
      : 'Custom workflow work is a quoted retainer. It is not a self-serve automation desk.',
  },
  {
    question: 'How are support retainers billed?',
    answer: SUPPORT_STARTER
      ? `${SUPPORT_STARTER.name} (${SUPPORT_STARTER.id}) is ${paiseToRupees(SUPPORT_STARTER.price_monthly_paise)} per month. ${SUPPORT_PRO ? `${SUPPORT_PRO.name} (${SUPPORT_PRO.id}) is ${paiseToRupees(SUPPORT_PRO.price_monthly_paise)} per month.` : ''} ${CATALOG_TAX_NOTE} Those SKUs sell staff hours. They are not an automation SKU.`
      : `Support retainer prices come from the plan registry. ${CATALOG_TAX_NOTE} They are staff hours, not an automation SKU.`,
  },
  {
    question: 'Is there a published automation SLA or execution clock on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish an execution count, a webhook latency, or a workflow uptime figure. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a VaultAutomation guarantee.`
      : 'This landing does not publish an execution count, a webhook latency, or a workflow uptime figure. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for automation that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted workflow or retainer is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultAutomationPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultAutomation"
        eyebrowIcon="server"
        title={
          <>
            No automation SKU.{' '}
            <span className="text-signal">Dual-control, inventory desks, and retainers.</span>
          </>
        }
        description={`VaultHost does not sell a VaultAutomation catalog product and does not run a live workflow fleet. There is no visual canvas and no signed-in automation desk. Irreversible mutations stay on the Action Gateway. Adjacent shipped paths are inventory desks such as queues and pages, plus quoted staff hours. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/retainers/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Retainer catalog <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/docs/ai-agent/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Read dual-control notes
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Automation plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Dual-control</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Critical ops need two staff</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No canvas</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No signed-in workflow desk</div>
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
                What ships for VaultAutomation today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no automation SKU, no signed-in canvas, and no published integration
                catalog. This landing maps the paths that do exist: Action Gateway dual-control,
                queue and pages inventory, pipeline honesty on the CI/CD and AI pipeline landings,
                and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Workflow className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Inbox className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Inbox className="w-8 h-8 text-signal mb-4" /> : null}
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
              Action Gateway: dual-control for irreversible ops
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The Action Gateway classifies mutations by blast radius. It is a confirmation,
              approval, and audit plane. It is not a visual workflow product and it does not run
              an unsupervised automation fleet.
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
                <li>Confirm there is no VaultAutomation plan id. Do not check out an automation SKU that is not published.</li>
                <li>Open /portal/cloud after sign-in. That hub lists the shipped inventory desks. It does not list a workflow canvas.</li>
                <li>If you need queue records, buy queues-starter and open the queues desk. Broker status is reported separately.</li>
                <li>If you need git-backed project records, buy pages-starter and read the CI/CD landing before you expect a pipeline.</li>
                <li>Treat irreversible mutations as Action Gateway work. Critical deletes need two distinct staff approvals.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent a workflow run.</li>
              </ol>
              <Link href="/portal/cloud/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the cloud hub <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Related honesty pages</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                AI pipelines have no pipeline SKU. AI ops has no unsupervised fleet. VaultChat maps
                to tickets and assistants. Those landings are adjacent. They are not a
                VaultAutomation product.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or an automation datacenter.
              </p>
              <Link href="/vaulthost/ai-pipelines/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read AI pipeline notes <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Shipped desks and registry rows
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not
              a VaultAutomation product. They are adjacent inventory and staff-hour paths.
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {ADJACENT_PLANS.map((plan) => (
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
                  This SKU sells inventory on a signed-in desk. It does not open a workflow canvas
                  or a live automation fleet.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={plan.category === 'queues' ? '/vaulthost/queues/' : '/vaulthost/pages/'}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Read the desk landing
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
                  Retainer hours are staff work. They do not open a VaultAutomation desk, a visual
                  canvas, or a live automation fleet.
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
              Questions before you treat this as a workflow product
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
                  <li>Confirm there is no VaultAutomation SKU on this page. Do not check out an automation id that is not in the registry.</li>
                  <li>If you already have an account, open the cloud hub. Look for the shipped inventory desks, not a canvas.</li>
                  <li>If you need queue inventory, order queues-starter and read the queues landing.</li>
                  <li>If you need git-backed project records, order pages-starter and read the CI/CD landing.</li>
                  <li>Treat Action Gateway as dual-control for irreversible ops. Do not expect an unsupervised mutation.</li>
                  <li>Read AI pipeline notes before you treat this page as an AI workflow product.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/cloud/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Cloud hub <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/queues/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Queues landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ci-cd/" className="inline-flex items-center gap-2 text-sm text-signal">
                    CI/CD notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ai-ops/" className="inline-flex items-center gap-2 text-sm text-signal">
                    AI ops notes <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/vaultautomation-dual-control-and-retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How VaultAutomation actually ships <ArrowRight className="h-4 w-4" />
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
                  <li>No VaultAutomation SKU, execution tariff, or free workflow tier is published.</li>
                  <li>No visual canvas, node library, or counted integration catalog.</li>
                  <li>No signed-in automation desk on the portal cloud hub.</li>
                  <li>No live automation fleet and no published customer workflow hostname.</li>
                  <li>No webhook latency figure and no execution allowance.</li>
                  <li>Action Gateway is dual-control. It is not unsupervised automation.</li>
                  <li>Queue inventory is not a workflow engine. A live broker is not claimed.</li>
                  <li>Pages inventory and CI/CD notes are not a workflow canvas.</li>
                  <li>Retainers are staff hours. They do not open a VaultAutomation desk.</li>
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
