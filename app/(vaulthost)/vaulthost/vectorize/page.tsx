import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Database,
  Headphones,
  KeyRound,
  MessageSquare,
  Ticket,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { listOffices } from '@/lib/locations/registry';
import {
  AI_KEY_PREFIX,
  AI_KEY_SCOPE,
  AI_PORTAL_PATH,
  AI_PUBLIC_CHAT_PATH,
  AI_SESSION_API,
  MAX_AI_KEYS,
} from '@/lib/ai/gatewayDesk';
import { QUERY_RUNNER_ABSENT } from '@/lib/managed-db/inventory';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const AI_PLANS = getActivePlans('ai_services');
const DB_PLANS = getActivePlans('managed_db');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const OFFICES = listOffices();
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const SHIPPED_PATHS = [
  {
    title: 'No Vectorize catalog SKU',
    detail:
      'The plan registry has no Vectorize or Vector DB category and no vector plan id. Checkout rejects ids that are not in the registry. This landing does not invent a starter index pack, a per-vector tariff, or a business embeddings bundle.',
  },
  {
    title: 'No signed-in vector desk',
    detail:
      'The cloud hub lists storage, managed databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and the AI Gateway. There is no /portal/cloud/vectorize desk, no index console, and no upsert or query API for stored vectors.',
  },
  {
    title: 'AI Gateway sells chat keys, not a vector index',
    detail: `Paid AI Gateway plans mint account keys on ${AI_PORTAL_PATH}. Keys use the ${AI_KEY_PREFIX} prefix and the ${AI_KEY_SCOPE} scope. Completions stay closed until a live probe succeeds. That desk is chat completions. It is not a vector store.`,
  },
  {
    title: 'Managed database inventory waits for a host',
    detail:
      'Paid db-starter, db-pro, and db-enterprise SKUs create PostgreSQL 17 or MySQL 8 inventory on /portal/cloud/database. Host and connection fields appear only after they are recorded. A recorded host is not a vector index and not a published similarity search.',
  },
  {
    title: 'The query runner stays unattached until a PostgreSQL host and credentials are recorded',
    detail: `${QUERY_RUNNER_ABSENT.title}. SQL stays unattached until a PostgreSQL host and credentials are recorded. Until then the query action returns 501. That response is not a nearest-neighbor result.`,
  },
  {
    title: 'This repo does not ship a customer vector plane',
    detail:
      'There is no customer vector table, no published index algorithm, no dimension ceiling, no recall percentage, and no live search hostname. Control-plane PostgreSQL on this deployment is not sold as a Vectorize product.',
  },
  {
    title: 'Support is a ticket, not an index pipeline',
    detail:
      'Portal support opens a staff thread. A ticket is not a vector upsert job, not a retrieval pipeline, and not a published query latency.',
  },
  {
    title: 'Custom retrieval work is a retainer',
    detail:
      'If you need staff to design storage or AI Gateway usage around your application, buy a support or DevOps retainer. Retainer hours do not open a Vectorize desk and do not attach a live vector search plane.',
  },
];

const AI_FACTS = [
  {
    title: 'Keys are shown once',
    detail: `Open ${AI_PORTAL_PATH} after a paid AI Gateway plan. Mint a key and copy the secret immediately. Later lists show a prefix only. An account may keep up to ${MAX_AI_KEYS} active keys.`,
  },
  {
    title: 'Runtime is a live probe',
    detail:
      'The desk reports unconfigured, unreachable, rejected, or operational. Completions stay closed until the probe lists model ids. An empty model list stays empty. The desk does not invent a completion.',
  },
  {
    title: 'Chat path on this deployment',
    detail: `Session chat uses ${AI_SESSION_API}. Public chat uses POST ${AI_PUBLIC_CHAT_PATH} with a minted key. There is no public embeddings path and no public vector query path on this deployment.`,
  },
  {
    title: 'Unsupported actions stay refused',
    detail:
      'The signed-in AI desk accepts key create, key revoke, and chat or completion. An embed, upsert, or vector-query action is not a shipped desk verb. Semantic cache purge is not a self-serve customer action.',
  },
];

const DB_FACTS = [
  {
    title: 'Request inventory after you pay',
    detail:
      'Open /portal/cloud/database after a managed-database plan. Name the instance, choose PostgreSQL 17 or MySQL 8, and pick an inventory region label. Status stays pending until a host is recorded.',
  },
  {
    title: 'Connection fields after assignment',
    detail:
      'Host, port, database name, and username appear only after a host is recorded. The desk does not return the password. An unpublished host is not a connection string.',
  },
  {
    title: 'SQL from the desk is not executed',
    detail:
      'SQL from this desk is not executed. There is no live query console on this server. Do not treat a managed-database row as a vector search console.',
  },
  {
    title: 'Catalog sizes are labels',
    detail:
      'vCPU, RAM, and storage figures on the managed-database SKUs are catalog labels. They are not a published vector capacity, not a replica fleet, and not a backup browser.',
  },
];

const FAQS = [
  {
    question: 'Is there a Vectorize or Vector DB SKU I can buy?',
    answer:
      'No. The plan registry has no Vectorize category and no vector plan id. This landing does not sell a starter index pack, a per-vector tariff, or a business embeddings bundle. Checkout rejects ids that are not published.',
  },
  {
    question: 'Can I store and query vectors in the portal today?',
    answer:
      'No. There is no signed-in vector desk, no index name field, no upsert form, and no query console. Saving an AI key or a database inventory row does not create a vector index.',
  },
  {
    question: 'Does the AI Gateway return embeddings I can store?',
    answer: `The shipped AI Gateway path is chat completions. Keys use the ${AI_KEY_SCOPE} scope. Completions require a successful probe. The public path is ${AI_PUBLIC_CHAT_PATH}. This landing does not publish an embeddings catalog or a vector insert API.`,
  },
  {
    question: 'Does a managed database include vector search?',
    answer:
      'No. db-starter, db-pro, and db-enterprise sell PostgreSQL 17 or MySQL 8 inventory. Host fields appear after assignment. The query runner returns 501 until a PostgreSQL host and credentials are recorded. That desk is not a vector search product.',
  },
  {
    question: 'Is there a published query latency or index size?',
    answer:
      'No. This landing does not publish a millisecond query time, a dimension count, an index algorithm, a vector ceiling, or a recall percentage. Those figures are not in the claims registry as Vectorize measurements.',
  },
  {
    question: 'Can I build retrieval for my application on VaultHost?',
    answer:
      'You can buy AI Gateway chat completions after a live probe, and you can request managed-database inventory. Neither path is a hosted retrieval product. Custom application work is a quoted retainer, not a catalog Vectorize SKU.',
  },
  {
    question: 'What do the adjacent AI Gateway plans cost?',
    answer: AI_PLANS.length
      ? AI_PLANS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') + `. ${CATALOG_TAX_NOTE} Those SKUs sell the AI desk. They are not a Vectorize product.`
      : `AI Gateway prices come from the plan registry. ${CATALOG_TAX_NOTE} They are not a Vectorize SKU.`,
  },
  {
    question: 'What do the adjacent managed-database plans cost?',
    answer: DB_PLANS.length
      ? DB_PLANS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') +
        `. ${CATALOG_TAX_NOTE} Those SKUs sell database inventory. They are not a Vectorize product.`
      : `Managed-database prices come from the plan registry. ${CATALOG_TAX_NOTE} They are not a Vectorize SKU.`,
  },
  {
    question: 'Can staff design retrieval for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not open a Vectorize desk or a live vector search plane.`
      : 'Staff hours are a quoted retainer. They do not open a Vectorize desk.',
  },
  {
    question: 'How do I ask for vector work that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VectorizePage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Vectorize"
        title={
          <>
            No Vectorize SKU.{' '}
            <span className="text-signal">AI Gateway and managed-db inventory are the shipped paths.</span>
          </>
        }
        description={`VaultHost does not sell a Vectorize catalog product and does not run a live customer vector index, similarity search API, or embeddings store. Paid AI Gateway plans mint chat keys after a live probe. Paid managed-database plans store PostgreSQL 17 or MySQL 8 inventory until a host is recorded. The query runner returns 501 until a PostgreSQL host and credentials are recorded. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={`${AI_PORTAL_PATH}/`}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open the AI desk <ArrowRight className="h-4 w-4" />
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
              <div className="text-xs sm:text-sm text-text-muted-v4">Vectorize plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Chat</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">AI Gateway keys use the chat scope</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Host</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Managed DB fields after assignment</div>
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
                What ships for Vectorize today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in vector desk, no Vectorize SKU, and no published search hostname.
                This landing maps the paths that do exist: AI Gateway chat keys, managed-database
                inventory, a 501 query runner, portal support, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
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
              Adjacent AI Gateway desk: keys, probe, and chat
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Sign in and open {AI_PORTAL_PATH}. Completions use {AI_SESSION_API} on the session or POST{' '}
              {AI_PUBLIC_CHAT_PATH} with a minted key. That is the shipped AI path. It is not Vectorize.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {AI_FACTS.map((item) => (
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
                <li>Confirm there is no Vectorize plan id. Do not check out a vector SKU that is not published.</li>
                <li>If you need chat completions, buy ai-gateway-starter or ai-gateway-pro and open the AI desk.</li>
                <li>Mint a key, copy the secret once, and send chat only after the probe succeeds.</li>
                <li>If you need a database record, buy a managed-database plan and wait for a recorded host.</li>
                <li>Do not send SQL from the managed-database desk. The query runner returns 501 until a PostgreSQL host and credentials are recorded.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer.</li>
              </ol>
              <Link href={`${AI_PORTAL_PATH}/`} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the AI desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Managed database inventory</h3>
              <div className="space-y-4">
                {DB_FACTS.map((item) => (
                  <div key={item.title}>
                    <h4 className="text-sm font-medium text-text-primary-v4 mb-1">{item.title}</h4>
                    <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mt-4">
                Published offices: {OFFICES.map((office) => office.city).join(', ')}. Those cities are
                office records. This landing does not claim a vector datacenter.
              </p>
              <Link href="/portal/cloud/database/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the database desk <ArrowRight className="h-3.5 w-3.5" />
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
              Vectorize product. They sell AI Gateway chat keys, managed-database inventory, or staff
              hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {AI_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · adjacent AI desk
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
                  This SKU is not a Vectorize product and does not publish a vector index hostname.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/ai-gateway/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    AI Gateway landing
                  </Link>
                </div>
              </PanelCard>
            ))}

            {DB_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · adjacent database inventory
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
                  This SKU is not a Vectorize product. Connection fields appear after a host is recorded.
                  The query runner stays unattached until a PostgreSQL host and credentials are recorded.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/managed-databases/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Managed DB landing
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
                  Retainer hours are staff work. They do not open a Vectorize desk or a live vector
                  search plane.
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
              Questions before you treat this as a vector plane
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
                  <li>Confirm there is no Vectorize SKU on this page. Do not check out a vector id that is not in the registry.</li>
                  <li>If you need chat completions, buy an AI Gateway plan, mint a key, and wait for a successful probe.</li>
                  <li>If you need a database record, buy a managed-database plan and wait for a recorded host.</li>
                  <li>Do not treat the 501 query runner as a vector search result.</li>
                  <li>If a paid service has a problem, open portal support with the service id.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href={`${AI_PORTAL_PATH}/`} className="inline-flex items-center gap-2 text-sm text-signal">
                    AI desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/cloud/database/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Database desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ai-gateway/" className="inline-flex items-center gap-2 text-sm text-signal">
                    AI Gateway landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/inference/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Completions landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/managed-databases/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Managed DB landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/vectorize-no-vector-sku/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How Vectorize maps to shipped AI and DB paths <ArrowRight className="h-4 w-4" />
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
                  <li>No Vectorize SKU, per-vector tariff, or free index pack is published.</li>
                  <li>No signed-in vector desk, index console, upsert API, or query API.</li>
                  <li>No published query latency, dimension ceiling, index algorithm, vector count, or recall percentage.</li>
                  <li>No hosted retrieval pipeline, visual search product, or recommendation engine.</li>
                  <li>No public embeddings path on this deployment. Chat keys use the {AI_KEY_SCOPE} scope.</li>
                  <li>AI Gateway completions stay closed until a live probe succeeds.</li>
                  <li>Managed-database host fields appear only after assignment. The query runner returns 501 until a PostgreSQL host and credentials are recorded.</li>
                  <li>A support ticket is a staff thread. It is not an index pipeline.</li>
                  <li>Retainers are staff hours. They do not open a Vectorize desk.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  Account AI keys are capped at {MAX_AI_KEYS}. That figure is a desk limit, not vector
                  capacity. <MessageSquare className="inline h-3.5 w-3.5" /> Completions remain chat.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
