import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  GitBranch,
  Headphones,
  Server,
  Shield,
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
  MAX_BRANCH,
  MAX_BUILD_COMMAND,
  MAX_DEPLOYMENTS,
  MAX_OUTPUT_DIR,
  MAX_PROJECT_NAME,
  MIN_PROJECT_NAME,
  PAGES_PORTAL_PATH,
} from '@/lib/pages/inventory';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const PAGES_PLANS = getActivePlans('pages')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const PAGES_PLAN = getPlan('pages-starter');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');

const SERVER_STACKS = [
  {
    name: 'WordPress stack',
    detail: 'Installs a web server, PHP, a database, and WordPress files. The site wizard still waits for you.',
  },
  {
    name: 'Node runtime stack',
    detail: 'Installs a Node runtime, a process manager, and a reverse proxy. You still deploy your own repository over SSH.',
  },
  {
    name: 'Container runtime stack',
    detail: 'Installs a container engine and compose plugin so a compose file can be started on the server.',
  },
  {
    name: 'Web, database, and PHP stack',
    detail: 'Installs a web server, a database, and PHP. No application files are copied.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No CI/CD catalog SKU',
    detail:
      'The plan registry has no CI/CD category and no pipeline plan id. Checkout rejects ids that are not in the registry. This landing does not invent a runner price, a preview-environment tariff, or a free pipeline tier.',
  },
  {
    title: 'Pages project inventory',
    detail: PAGES_PLAN
      ? `${PAGES_PLAN.name} (${PAGES_PLAN.id}) is the active Pages SKU. The portal desk stores a project name, HTTPS git remote, branch, build command, output directory, and optional hostname. Creating a project does not publish a preview URL or a global CDN deploy.`
      : 'The Pages desk stores a project name, git remote, branch, build notes, and optional hostname. Creating a project does not publish a preview URL.',
  },
  {
    title: 'Deploy request is a queued row',
    detail:
      'A signed-in customer can record a deploy request on an owned Pages project. The API writes a queued deployment row and a note. It does not clone the remote, run tests, or issue a preview URL when no builder is attached.',
  },
  {
    title: 'Builder status is a probe',
    detail:
      'The Pages desk reports whether a builder URL is missing, loopback, unreachable, or answering a health check. A successful probe is not a live pipeline fleet and is not a finished production deploy.',
  },
  {
    title: 'Staff Pages inventory',
    detail:
      'Staff can list customer Pages projects, git remotes, branches, stored hostnames, and builder status. That desk is inventory. It does not operate a public builder fleet from this landing.',
  },
  {
    title: 'SSH stacks after credentials',
    detail:
      'Application code that must run today belongs on a paid server. Portal Deploy can queue a stack on that host after an address and credentials exist. The Node stack installs a runtime. You still deploy your own repository over SSH.',
  },
];

const DESK_FACTS = [
  {
    title: 'What the Pages desk stores',
    detail: `Project names are ${MIN_PROJECT_NAME}–${MAX_PROJECT_NAME} characters. The git remote must be an HTTPS URL with owner and repository. Branch length is capped at ${MAX_BRANCH} characters. Build command is a single line up to ${MAX_BUILD_COMMAND} characters. Output directory is a relative path up to ${MAX_OUTPUT_DIR} characters. A hostname appears only when you save one.`,
  },
  {
    title: 'Creates need a paid Pages plan',
    detail:
      'Unpaid accounts cannot create a Pages project or record a deploy request. Sign in on the same account that holds the paid plan. Staff identities are a separate path.',
  },
  {
    title: 'Deployments and logs stay empty until stored',
    detail: `The desk lists up to ${MAX_DEPLOYMENTS} stored deployment rows per project when they exist. Empty lists stay empty. The desk does not invent build logs, timestamps, or preview URLs.`,
  },
  {
    title: 'Meters are not collected',
    detail:
      'Deploy counts, build duration, bandwidth, and visitor analytics are not collected on the Pages desk. Inventory writes are not usage meters. This landing does not publish a pipeline duration.',
  },
];

const FAQS = [
  {
    question: 'Is there a VaultHost CI/CD SKU I can buy?',
    answer:
      'No. The plan registry has no CI/CD category. This landing does not sell a pipeline product, a runner SKU, or a preview-environment plan. Related paid paths are Pages project inventory and, when you need staff hours, the Managed DevOps Retainer.',
  },
  {
    question: 'What can I store today for a git-backed site?',
    answer: PAGES_PLAN
      ? `Buy ${PAGES_PLAN.id}, then open the portal Pages desk. Store a project name, HTTPS git remote, branch, build command, output directory, and optional hostname. That record is inventory. It is not a finished deploy.`
      : 'Buy a Pages plan from the registry, then store project inventory on the portal Pages desk. That record is not a finished deploy.',
  },
  {
    question: 'Does a git push start a pipeline?',
    answer:
      'No. Saving a git remote does not listen for repository webhooks. There is no published YAML pipeline, no matrix runner, and no automatic test-build-deploy clock on this platform. A later deploy request writes a queued row. It does not start a live build when no builder is attached.',
  },
  {
    question: 'Will I get a preview URL after I create a project?',
    answer:
      'No. Creating a project records inventory. A hostname appears only when you store one. The desk does not invent preview URLs. Builder status is reported separately.',
  },
  {
    question: 'What does builder status mean?',
    answer:
      'The desk probes the configured builder health endpoint. Missing, loopback, unreachable, and answering states are reported in copy. A reachable builder is not a global CDN publish, and this landing does not claim a finished production deploy from a probe.',
  },
  {
    question: 'How do I run an app that must be live now?',
    answer:
      'Order a paid server SKU, wait for staff to deliver credentials and an address, then use SSH from the service desk. Portal Deploy can install a catalog stack on that host after credentials exist. The Node stack leaves your repository for you to deploy. That path is SSH fulfillment, not a CI/CD product.',
  },
  {
    question: 'Can staff own a pipeline for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets include infra as code and CI/CD ownership as staff work on a quoted engagement. Hours, on-call, and capacity planning are labels on that row. Buying the retainer does not open a self-serve pipeline desk.`
      : 'Staff pipeline work is a quoted retainer. It is not a self-serve CI/CD desk.',
  },
  {
    question: 'How is Pages inventory billed?',
    answer: PAGES_PLAN
      ? `${PAGES_PLAN.name} is ${paiseToRupees(PAGES_PLAN.price_monthly_paise)} per month, or ${paiseToRupees(PAGES_PLAN.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE} That SKU sells Pages project inventory. A global CDN deploy is not claimed.`
      : `Pages prices come from the plan registry. ${CATALOG_TAX_NOTE}`,
  },
  {
    question: 'Is there a published pipeline SLA or deploy clock on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a pipeline duration, a rollback clock, or a preview-environment count. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a CI/CD guarantee.`
      : 'This landing does not publish a pipeline duration, a rollback clock, or a preview-environment count. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for a pipeline that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted pipeline or retainer is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultCICDPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost CI/CD"
        eyebrowIcon="server"
        title={
          <>
            No self-serve pipeline SKU.{' '}
            <span className="text-signal">Git inventory, staff deploy, quoted DevOps.</span>
          </>
        }
        description={`VaultHost does not sell a CI/CD catalog product and does not run a public builder fleet. Customers can store a git remote on Pages inventory, record a deploy request, and read builder status from a probe. Live application deploys today go through a paid server after staff credentials, or through a quoted DevOps retainer. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={PAGES_PLAN ? `/vaulthost/checkout/?plan=${PAGES_PLAN.id}&billing=monthly` : '/vaulthost/pricing/'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Checkout Pages inventory <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/?intent=quote&product=ci-cd"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Ask sales about a pipeline
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">CI/CD plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Git remote on the Pages desk</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Probe</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Builder status, not a fleet</div>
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
                What ships for CI/CD today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in pipeline desk, no runner SKU, and no published deploy clock.
                This landing maps the paths that do exist: Pages inventory, a queued deploy request,
                staff inventory, SSH stacks after credentials, and a DevOps retainer.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Workflow className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <GitBranch className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Terminal className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Shield className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Server className="w-8 h-8 text-signal mb-4" /> : null}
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
              SKUs are not a CI/CD product. They are the paid paths adjacent to git inventory
              and staff pipeline work.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {PAGES_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · Pages inventory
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

            {DEVOPS_PLAN ? (
              <PanelCard className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {DEVOPS_PLAN.id} · {DEVOPS_PLAN.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{DEVOPS_PLAN.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{DEVOPS_PLAN.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(DEVOPS_PLAN.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                <ul className="mt-6 space-y-2">
                  {DEVOPS_PLAN.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  CI/CD ownership on this row is staff work. It does not open a self-serve pipeline
                  desk or a builder fleet.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${DEVOPS_PLAN.id}&billing=monthly`}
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
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Pages desk: git inventory and deploy requests
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The signed-in desk is at {PAGES_PORTAL_PATH}. The API is /api/cloud/pages. Both
              treat inventory as the source of truth for this account.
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
                <li>Checkout a Pages plan in INR plus GST if you need project inventory. {CATALOG_TAX_CARD_NOTE}.</li>
                <li>Open the portal Pages desk and save the HTTPS git remote, branch, and build notes.</li>
                <li>Read builder status before you treat any hostname as live.</li>
                <li>Record a deploy request only if you need a queued row. That request is not a finished build.</li>
                <li>Use Portal Support with the project name if inventory is missing after payment.</li>
              </ol>
              <Link
                href={`${PAGES_PORTAL_PATH}/`}
                className="text-sm text-signal inline-flex items-center gap-1 mt-4"
              >
                Open the Pages desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">If the app must run today</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Portal Deploy lists catalog stacks for a server you already own. The command runs
                over SSH only after credentials and an address exist. Otherwise the command is
                saved for you to run. None of these stacks is a CI/CD pipeline.
              </p>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                {SERVER_STACKS.map((app) => (
                  <li key={app.name}>
                    <span className="text-text-primary-v4">{app.name}.</span> {app.detail}
                  </li>
                ))}
              </ul>
              <Link href="/portal/deploy/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open Portal Deploy <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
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
                  <li>Confirm there is no CI/CD SKU on this page. Do not check out a pipeline id that is not in the registry.</li>
                  <li>If you need git-backed project records, order pages-starter and open the Pages desk.</li>
                  <li>Store the HTTPS git remote, branch, build command, and optional hostname. Read builder status.</li>
                  <li>If the application must run now, order a paid server and wait for staff credentials.</li>
                  <li>Use SSH or Portal Deploy on that server. The Node stack still leaves repository deploy to you.</li>
                  <li>If you need staff to own a pipeline, ask sales about retainer-devops or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the project or service id when you open a ticket.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/pages/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Pages landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/serverless/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Serverless desks <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/store-pages-git-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How to store Pages git inventory <ArrowRight className="h-4 w-4" />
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
                  <li>No CI/CD SKU, runner fleet, or self-serve pipeline desk is published.</li>
                  <li>No webhook listener, YAML pipeline, matrix build, or cache product.</li>
                  <li>No invented preview URLs. A hostname appears only when it is stored.</li>
                  <li>A recorded deploy request is a queued row. It is not a finished production deploy.</li>
                  <li>Builder status is a health probe. A reachable adapter is not a global builder fleet.</li>
                  <li>No published pipeline duration, rollback clock, or unlimited preview environments.</li>
                  <li>Portal Deploy is SSH stack install after credentials. It is not continuous delivery.</li>
                  <li>The DevOps retainer is staff hours. Catalog CI/CD ownership is not a live desk.</li>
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
