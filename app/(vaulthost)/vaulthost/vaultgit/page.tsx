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
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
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
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();

const SHIPPED_PATHS = [
  {
    title: 'No VaultGit catalog SKU',
    detail:
      'The plan registry has no git category and no VaultGit plan id. Checkout rejects ids that are not in the registry. This landing does not invent a seat price, a repository tariff, or a free git tier.',
  },
  {
    title: 'Pages inventory stores a remote',
    detail: PAGES_PLAN
      ? `${PAGES_PLAN.name} (${PAGES_PLAN.id}) is the active Pages SKU. The portal desk stores a project name, HTTPS git remote, branch, build command, output directory, and optional hostname. That record is a URL and notes. It does not host the repository, copy commits, or open a clone endpoint.`
      : 'The Pages desk stores a project name, git remote, branch, build notes, and optional hostname. Saving a remote does not host the repository.',
  },
  {
    title: 'No signed-in VaultGit desk',
    detail:
      'The portal cloud hub lists storage, databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and the AI Gateway. There is no VaultGit desk, no repository browser, and no merge-request queue on that hub.',
  },
  {
    title: 'CI/CD landing is the pipeline truth',
    detail:
      'VaultHost does not sell a CI/CD SKU and does not run a public builder fleet. A Pages deploy request writes a queued row. Builder status is a health probe. This landing does not add Actions, runners, or a YAML pipeline on top of that inventory.',
  },
  {
    title: 'Staff Pages inventory',
    detail:
      'Staff can list customer Pages projects, stored git remotes, branches, hostnames, and builder status. That desk is inventory. It is not a managed git host and it is not a review product.',
  },
  {
    title: 'SSH stacks after credentials',
    detail:
      'Application code that must run today belongs on a paid server. Portal Deploy can queue a stack on that host after an address and credentials exist. The Node stack installs a runtime. You still deploy your own repository over SSH. That path is fulfillment, not git hosting.',
  },
];

const DESK_FACTS = [
  {
    title: 'What the Pages desk stores',
    detail: `Project names are ${MIN_PROJECT_NAME}–${MAX_PROJECT_NAME} characters. The git remote must be an HTTPS URL with owner and repository. Branch length is capped at ${MAX_BRANCH} characters. Build command is a single line up to ${MAX_BUILD_COMMAND} characters. Output directory is a relative path up to ${MAX_OUTPUT_DIR} characters. A hostname appears only when you save one.`,
  },
  {
    title: 'A stored remote is not a hosted repo',
    detail:
      'Pages inventory keeps the HTTPS URL you type. VaultHost does not publish a git clone URL, an SSH git endpoint, or a repository quota from this landing. Empty remote fields stay empty. The desk does not invent sample repositories.',
  },
  {
    title: 'Creates need a paid Pages plan',
    detail:
      'Unpaid accounts cannot create a Pages project or record a deploy request. Sign in on the same account that holds the paid plan. Staff identities are a separate path.',
  },
  {
    title: 'Deployments stay empty until stored',
    detail: `The desk lists up to ${MAX_DEPLOYMENTS} stored deployment rows per project when they exist. Empty lists stay empty. A deploy request is a queued row. It does not clone the remote or issue a preview URL when no builder is attached.`,
  },
];

const FAQS = [
  {
    question: 'Is there a VaultGit SKU I can buy?',
    answer:
      'No. The plan registry has no VaultGit category and no git plan id. This landing does not sell repository hosting, a seat tariff, or an Actions pack. The paid path adjacent to a git remote is Pages project inventory.',
  },
  {
    question: 'Does VaultHost host my repositories?',
    answer:
      'No. This landing does not publish a customer git host, a clone URL, or an SSH git endpoint. Keep the repository on the host you already use. VaultHost can store that HTTPS remote as Pages inventory after you buy a Pages plan.',
  },
  {
    question: 'What can I store today for a git-backed site?',
    answer: PAGES_PLAN
      ? `Buy ${PAGES_PLAN.id}, then open the portal Pages desk. Store a project name, HTTPS git remote, branch, build command, output directory, and optional hostname. That record is inventory. It is not a finished deploy and it is not a hosted repository.`
      : 'Buy a Pages plan from the registry, then store project inventory on the portal Pages desk. That record is not a hosted repository.',
  },
  {
    question: 'Does this landing include review, issues, or a package registry?',
    answer:
      'No. There is no merge-request desk, no issue tracker, no large-file store, and no container or language package registry sold as VaultGit. Those surfaces are not in the plan registry.',
  },
  {
    question: 'Does a git push start Actions or a pipeline?',
    answer:
      'No. Saving a git remote does not listen for repository webhooks. There is no published Actions runner, no YAML pipeline, and no automatic test-build-deploy clock on this platform. Read /vaulthost/ci-cd/ for the shipped deploy paths.',
  },
  {
    question: 'How do I run an app that must be live now?',
    answer:
      'Order a paid server SKU, wait for staff to deliver credentials and an address, then use SSH from the service desk. Portal Deploy can install a catalog stack on that host after credentials exist. The Node stack leaves your repository for you to deploy.',
  },
  {
    question: 'Can staff host git or own a pipeline for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets include infra as code and CI/CD ownership as staff work on a quoted engagement. Buying the retainer does not open a VaultGit desk, a clone URL, or a self-serve runner.`
      : 'Staff git or pipeline work is a quoted retainer. It is not a self-serve VaultGit desk.',
  },
  {
    question: 'How is Pages inventory billed?',
    answer: PAGES_PLAN
      ? `${PAGES_PLAN.name} is ${paiseToRupees(PAGES_PLAN.price_monthly_paise)} per month, or ${paiseToRupees(PAGES_PLAN.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE} That SKU sells Pages project inventory. Git hosting is not claimed.`
      : `Pages prices come from the plan registry. ${CATALOG_TAX_NOTE}`,
  },
  {
    question: 'Is there a published git SLA or clone clock on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a repository uptime figure, a clone SLA, or a runner clock. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a VaultGit guarantee.`
      : 'This landing does not publish a repository uptime figure, a clone SLA, or a runner clock. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for git hosting that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultGitPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultGit"
        eyebrowIcon="server"
        title={
          <>
            No git-host SKU.{' '}
            <span className="text-signal">Pages inventory stores the remote.</span>
          </>
        }
        description={`VaultHost does not sell a VaultGit catalog product, does not run a customer git host, and does not ship built-in Actions or runners. Customers can store an HTTPS git remote on Pages inventory. Pipeline questions belong on the CI/CD landing. Staff hours belong on a quoted retainer. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={PAGES_PLAN ? `/vaulthost/checkout/?plan=${PAGES_PLAN.id}&billing=monthly` : '/vaulthost/pricing/'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Checkout Pages inventory <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/ci-cd/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Read the CI/CD landing
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">VaultGit plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">HTTPS remote on the Pages desk</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No clone host</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Repository stays on your remote</div>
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
                What ships for VaultGit today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in VaultGit desk, no repository SKU, and no published clone
                endpoint. This landing maps the paths that do exist: Pages inventory, the CI/CD
                landing, staff inventory, SSH stacks after credentials, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <GitBranch className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Terminal className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Shield className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Workflow className="w-8 h-8 text-signal mb-4" /> : null}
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
              SKUs are not a VaultGit product. They are the paid paths adjacent to a stored
              git remote and staff hours.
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

            {[SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].map((plan) =>
              plan ? (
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
                  <ul className="mt-6 space-y-2">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                        <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-text-muted-v4 mt-4">
                    Retainer hours are staff work. They do not open a VaultGit desk, a clone URL, or
                    a self-serve Actions runner.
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
              ) : null
            )}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Pages desk: store the remote, not the repository
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The signed-in desk is at {PAGES_PORTAL_PATH}. The API is /api/cloud/pages. Both treat
              inventory as the source of truth for this account. There is no /portal VaultGit desk
              on the cloud hub.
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
                <li>Confirm there is no VaultGit plan id. Do not check out a git SKU that is not published.</li>
                <li>Checkout a Pages plan in INR plus GST if you need project inventory. {CATALOG_TAX_CARD_NOTE}.</li>
                <li>Open the portal Pages desk and save the HTTPS git remote, branch, and build notes.</li>
                <li>Read builder status before you treat any hostname as live.</li>
                <li>Keep the repository on your existing remote. VaultHost does not clone it for you.</li>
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
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Where code runs</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                Self-serve hosting checkout accepts India GA ids:{' '}
                {GA_REGIONS.map((region) => region.id).join(', ')}. Default fulfillment is
                staff-managed until a node adapter is assigned. Portal Deploy lists catalog stacks
                for a server you already own. The command runs over SSH only after credentials and
                an address exist.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or a git datacenter.
              </p>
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
              Questions before you treat this as git hosting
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
                  <li>Confirm there is no VaultGit SKU on this page. Do not check out a git id that is not in the registry.</li>
                  <li>If you need git-backed project records, order pages-starter and open the Pages desk.</li>
                  <li>Store the HTTPS git remote, branch, build command, and optional hostname. Read builder status.</li>
                  <li>Read the CI/CD landing before you expect a push to start a pipeline.</li>
                  <li>If the application must run now, order a paid server and wait for staff credentials.</li>
                  <li>Use SSH or Portal Deploy on that server. The Node stack still leaves repository deploy to you.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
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
                  <Link href="/vaulthost/ci-cd/" className="inline-flex items-center gap-2 text-sm text-signal">
                    CI/CD landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Hosting plans <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/vaultgit-pages-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How VaultGit maps to Pages inventory <ArrowRight className="h-4 w-4" />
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
                  <li>No VaultGit SKU, seat tariff, or repository price is published.</li>
                  <li>No customer git host, clone URL, SSH git endpoint, or LFS store.</li>
                  <li>No merge requests, issues, package registry, or migration assistant.</li>
                  <li>No built-in Actions, runners, YAML pipeline, or webhook listener.</li>
                  <li>A stored HTTPS remote is inventory. It does not copy commits onto VaultHost.</li>
                  <li>No invented preview URLs. A hostname appears only when it is stored.</li>
                  <li>Portal Deploy is SSH stack install after credentials. It is not git hosting.</li>
                  <li>Retainers are staff hours. They do not open a VaultGit desk.</li>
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
