import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { ArrowRight, Code2, Inbox, Layout, Shield } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { getActivePlans, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  MAX_SCRIPT_BYTES,
  WORKERS_DOCS_PATH,
  WORKERS_PORTAL_PATH,
} from '@/lib/workers/inventory';
import {
  MAX_DEPLOYMENTS,
  PAGES_DOCS_PATH,
  PAGES_PORTAL_PATH,
} from '@/lib/pages/inventory';
import { MAX_MAX_LENGTH, MAX_MESSAGE_ROWS } from '@/lib/queues/inventory';

const SCRIPT_KB = Math.round(MAX_SCRIPT_BYTES / 1024);
const QUEUES_PORTAL_PATH = '/portal/cloud/queues';
const QUEUES_DOCS_PATH = '/vaulthost/queues';

const WORKER_PLANS = getActivePlans('edge_compute');
const PAGES_PLANS = getActivePlans('pages');
const QUEUE_PLANS = getActivePlans('queues');

const DESKS = [
  {
    name: 'VaultWorkers',
    icon: Code2,
    landing: `${WORKERS_DOCS_PATH}/`,
    portal: `${WORKERS_PORTAL_PATH}/`,
    api: '/api/cloud/workers',
    summary:
      'Stores a worker name, planned route, and source. Requests to /w/<name>/ run that script on this deployment.',
    ships: [
      `Source up to ${SCRIPT_KB} KB per worker.`,
      'Inventory suspend and resume. Logs appear only when rows exist.',
      'Creates need a paid Workers plan. Runtime status is reported on the desk.',
    ],
    doesNot: [
      'Saving a script is not a worldwide isolate deploy.',
      'Latency, PoP count, and cold-start time are not published.',
      'A loopback workerd URL is a local adapter, not a fleet.',
    ],
  },
  {
    name: 'VaultPages',
    icon: Layout,
    landing: `${PAGES_DOCS_PATH}/`,
    portal: `${PAGES_PORTAL_PATH}/`,
    api: '/api/cloud/pages',
    summary:
      'Stores a project name, git remote, branch, build command, output directory, and optional hostname. Framework names are planning notes.',
    ships: [
      `Up to ${MAX_DEPLOYMENTS} stored deployment rows per project when they exist.`,
      'A hostname appears only when you save one. Empty stays empty.',
      'Creates need a paid Pages plan. Builder status is reported on the desk.',
    ],
    doesNot: [
      'Creating a project does not publish a global Pages CDN. /p/<name>/ reports stored deployment state.',
      'A reachable builder is not a global Pages CDN.',
      'Under-30-second deploy times and edge bandwidth figures are not published.',
    ],
  },
  {
    name: 'VaultQueues',
    icon: Inbox,
    landing: `${QUEUES_DOCS_PATH}/`,
    portal: `${QUEUES_PORTAL_PATH}/`,
    api: '/api/cloud/queues',
    summary:
      'Stores queue names, optional max length, and an optional failed-queue name for the signed-in account. Empty inventory stays empty.',
    ships: [
      `Max length, when set, is between 1 and ${MAX_MAX_LENGTH.toLocaleString('en-IN')}.`,
      `The desk lists up to ${MAX_MESSAGE_ROWS} stored message rows when they exist.`,
      'Creates need a paid Queues plan. Broker status is reported on the desk.',
    ],
    doesNot: [
      'Publish, consume, ack, and purge run on this deployment message store.',
      'The default desk states that no live queue broker is attached.',
      'Throughput, consumer lag, and exactly-once delivery are not published.',
    ],
  },
] as const;

function PlanList({
  title,
  plans,
}: {
  title: string;
  plans: ReturnType<typeof getActivePlans>;
}) {
  return (
    <PanelCard className="h-full bg-ink p-6">
      <h3 className="text-lg font-semibold text-text-primary-v4 mb-4">{title}</h3>
      <ul className="space-y-3">
        {plans.map((plan) => (
          <li key={plan.id} className="border-b border-hairline last:border-0 pb-3 last:pb-0">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-text-primary-v4 font-medium">{plan.name}</span>
              <span className="text-signal text-sm">{paiseToRupees(plan.price_monthly_paise)}/mo</span>
            </div>
            <p className="text-text-secondary-v4 text-sm mt-1">{plan.short_description}</p>
          </li>
        ))}
      </ul>
    </PanelCard>
  );
}

export default function VaultServerlessPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultHost serverless desks"
        title={
          <>
            Workers, Pages, and Queues on this account.{' '}
            <span className="text-signal">Inventory first. Runtime reported separately.</span>
          </>
        }
        description={`This landing is the umbrella for three signed-in desks that ship today: worker source inventory, Pages project inventory, and queue name inventory. There is no separate serverless SKU, no isolate fleet, no Pages CDN deploy, and no live queue broker claimed here. Data stays on this India-first deployment, billed in INR plus GST, with local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={`${WORKERS_PORTAL_PATH}/`}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open the workers desk <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/workers/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Workers landing
          </Link>
        </div>
      </PageHeroV4>

      <section className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">3 desks</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Workers, Pages, Queues</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Paid</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Creates need a plan</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Adapter</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Status on each desk</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}, local support</div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12">
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
                What serverless means on VaultHost today
              </h2>
              <p className="text-text-secondary-v4 text-base sm:text-lg max-w-3xl mx-auto">
                Checkout sells Workers, Pages, and Queues plans from the plan registry. Each desk
                keeps tenant inventory. Runtime, builder, and broker availability are live reports
                on those desks, not marketing timers on this page.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DESKS.map((desk) => {
              const Icon = desk.icon;
              return (
                <PanelCard key={desk.name} className="h-full bg-ink-surface-2 p-6 flex flex-col">
                  <Icon className="w-8 h-8 text-signal mb-4" />
                  <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">{desk.name}</h3>
                  <p className="text-text-secondary-v4 text-sm leading-relaxed mb-4">{desk.summary}</p>
                  <ul className="space-y-2 text-sm text-text-secondary-v4 mb-6 flex-grow">
                    {desk.ships.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <div className="flex flex-col gap-2 text-sm">
                    <Link href={desk.landing} className="inline-flex items-center gap-2 text-signal">
                      {desk.name} landing <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link href={desk.portal} className="text-text-muted-v4">
                      Signed-in desk {desk.portal}
                    </Link>
                  </div>
                </PanelCard>
              );
            })}
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
              Adapter status you will actually see
            </h2>
            <p className="text-text-secondary-v4 text-base sm:text-lg max-w-3xl mb-10">
              Operators may configure a workerd URL, a Pages builder URL, or leave queues without a
              broker. The desks report what they probe. A successful health check is not a global
              rollout.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <PanelCard className="h-full p-6">
              <h3 className="text-lg font-semibold text-text-primary-v4 mb-3">Workers runtime</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li>Unconfigured: isolate runtime is not attached. Recorded routes are not live handlers.</li>
                <li>Unreachable: inventory still saves. Runtime stays unconfirmed.</li>
                <li>Loopback: a local workerd adapter answered. That is not a fleet.</li>
                <li>Answered: health succeeded. Worldwide isolate deploy is still not claimed.</li>
              </ul>
              <p className="mt-4 text-xs text-text-muted-v4">Session API {DESKS[0].api}</p>
            </PanelCard>
            <PanelCard className="h-full p-6">
              <h3 className="text-lg font-semibold text-text-primary-v4 mb-3">Pages builder</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li>Unconfigured: projects are inventory. No preview URL is issued.</li>
                <li>Unreachable: a stored hostname is not a published site.</li>
                <li>Loopback: a local builder answered. That is not a CDN fleet.</li>
                <li>Answered: health succeeded. Preview URLs are still not invented.</li>
              </ul>
              <p className="mt-4 text-xs text-text-muted-v4">Session API {DESKS[1].api}</p>
            </PanelCard>
            <PanelCard className="h-full p-6">
              <h3 className="text-lg font-semibold text-text-primary-v4 mb-3">Queues broker</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li>Default on this control plane: broker not attached.</li>
                <li>Create and delete still write inventory names for the account.</li>
                <li>Publish, consume, and purge return that nothing was delivered.</li>
                <li>Stored message rows, when present, are inventory, not delivery proof.</li>
              </ul>
              <p className="mt-4 text-xs text-text-muted-v4">Session API {DESKS[2].api}</p>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
              What each desk refuses to invent
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DESKS.map((desk) => (
              <PanelCard key={`${desk.name}-limits`} className="h-full bg-ink-surface-2 p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-3">{desk.name}</h3>
                <ul className="space-y-2 text-sm text-text-secondary-v4">
                  {desk.doesNot.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
              How to start
            </h2>
            <ol className="space-y-4 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
              <li>
                Pick the desk that matches the work: worker source, a git-backed Pages project, or a
                named queue. There is no combined serverless checkout.
              </li>
              <li>
                Checkout the matching paid plan in INR plus GST. {CATALOG_TAX_CARD_NOTE}. Free Workers, Pages, and Queues
                SKUs are retired.
              </li>
              <li>
                Sign in and open the portal desk. Save inventory. Read the adapter banner before you
                treat a route, hostname, or queue as live.
              </li>
              <li>
                If the banner stays closed, keep the inventory and contact support with the account
                email. Do not assume a background deploy finished.
              </li>
            </ol>
            <p className="mt-6 text-sm text-text-muted-v4">
              Questions: {CONTACT.email.support} · {CONTACT.phone.primary}
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Link href={`${PAGES_PORTAL_PATH}/`} className="inline-flex items-center gap-2 text-sm text-signal">
                Open Pages desk <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href={`${QUEUES_PORTAL_PATH}/`} className="inline-flex items-center gap-2 text-sm text-signal">
                Open Queues desk <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
          <PanelCard className="h-full bg-ink p-6">
            <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Limits on this umbrella</h3>
            <ul className="space-y-3 text-sm text-text-secondary-v4">
              <li>No VaultCron SKU, scheduled isolate triggers, or event-streaming product.</li>
              <li>No published zero cold starts, V8 isolate fleet, or global PoP map.</li>
              <li>No exactly-once queue delivery, FIFO broker, or under-50ms publish claim.</li>
              <li>No native KV, storage, or SQL bindings sold from this landing.</li>
              <li>No pay-per-invocation meter. Request volume is not collected on these desks.</li>
              <li>
                Application code that must run today belongs on a paid server or another live desk
                whose adapter has answered. These three products store account inventory first.
              </li>
            </ul>
          </PanelCard>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
            Registry plans in INR
          </h2>
          <p className="text-text-secondary-v4 text-base sm:text-lg max-w-3xl mb-10">
            Monthly figures come from the plan registry. {CATALOG_TAX_NOTE} Full cycle tables live on each
            product landing. These SKUs sell inventory. Runtime, builder, and broker availability stay
            on the signed-in desks.
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <PlanList title="VaultWorkers" plans={WORKER_PLANS} />
            <PlanList title="VaultPages" plans={PAGES_PLANS} />
            <PlanList title="VaultQueues" plans={QUEUE_PLANS} />
          </div>
          <div className="mt-8 flex flex-col sm:flex-row gap-4 text-sm">
            <Link href="/vaulthost/workers/" className="text-signal">
              Workers plans and landing
            </Link>
            <Link href="/vaulthost/pages/" className="text-signal">
              Pages plans and landing
            </Link>
            <Link href="/vaulthost/queues/" className="text-signal">
              Queues plans and landing
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
