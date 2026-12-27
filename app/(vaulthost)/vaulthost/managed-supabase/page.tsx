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
import { listOffices } from '@/lib/locations/registry';
import {
  DATABASE_ENGINES,
  DATABASE_REGIONS,
  QUERY_RUNNER_ABSENT,
} from '@/lib/managed-db/inventory';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const DB_PLANS = getActivePlans('managed_db');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const OFFICES = listOffices();
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const DB_PORTAL_PATH = '/portal/cloud/database';
const DB_API_PATH = '/api/cloud/managed-db';
const VAULTBASE_PATH = '/vaulthost/managed-supabase';

const SHIPPED_PATHS = [
  {
    title: 'No VaultBase catalog SKU',
    detail:
      'The plan registry has no VaultBase category and no VaultBase plan id. Checkout rejects ids that are not in the registry. This landing does not invent a free developer pack, a production tier, or a business cluster price.',
  },
  {
    title: 'No signed-in VaultBase desk',
    detail: `The cloud hub lists storage, managed databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and the AI Gateway. There is no ${VAULTBASE_PATH} portal desk, no project console, and no customer backend-as-a-service API.`,
  },
  {
    title: 'Managed database inventory waits for a host',
    detail: `Paid db-starter, db-pro, and db-enterprise SKUs create PostgreSQL 17 or MySQL 8 inventory on ${DB_PORTAL_PATH}. Host and connection fields appear only after they are recorded. A recorded host is not a customer auth, realtime, storage, or functions stack.`,
  },
  {
    title: 'The query runner stays unattached until a PostgreSQL host and credentials are recorded',
    detail: `${QUERY_RUNNER_ABSENT.title}. SQL stays unattached until a PostgreSQL host and credentials are recorded. Until then the query action returns 501. That response is not a schema browser and not a live query console.`,
  },
  {
    title: 'The password is not returned by the desk',
    detail:
      'Host, port, database name, and username appear only after a host is recorded. The desk does not return the password. Staff inventory lists also omit passwords. Customer credentials appear only after they are delivered to the owning signed-in session.',
  },
  {
    title: 'This website’s own account store is not a customer product',
    detail:
      'This deployment keeps an account database inventory for its own records and for signed-in hosting. That control-plane store is not sold as a customer backend, not sold as operated auth-as-a-service, and not sold as a functions fleet.',
  },
  {
    title: 'Support is a ticket, not a project provisioner',
    detail:
      'Portal support opens a staff thread. A ticket is not a VaultBase project, not a realtime channel, and not a published connection count.',
  },
  {
    title: 'Custom backend work is a retainer',
    detail:
      'If you need staff to design database inventory or application hosting around your product, buy a support or DevOps retainer. Retainer hours do not open a VaultBase desk and do not attach a live customer backend plane.',
  },
];

const DB_FACTS = [
  {
    title: 'Request inventory after you pay',
    detail: `Open ${DB_PORTAL_PATH} after a managed-database plan. Name the instance, choose PostgreSQL 17 or MySQL 8, and pick an inventory region label. Status stays pending until a host is recorded.`,
  },
  {
    title: 'Connection fields after assignment',
    detail:
      'Host, port, database name, and username appear only after a host is recorded. The desk does not return the password. An unpublished host is not a connection string.',
  },
  {
    title: 'SQL from the desk is not executed',
    detail: `SQL from this desk is not executed. ${DB_API_PATH} returns 501 for query, run_query, and execute_sql. There is no live query console on this server.`,
  },
  {
    title: 'Catalog sizes are labels',
    detail:
      'vCPU, RAM, and storage figures on the managed-database SKUs are catalog labels. They are not a published connection ceiling, not a replica fleet, and not a backup browser.',
  },
];

const NOT_SHIPPED = [
  {
    title: 'No customer auth-as-a-service',
    detail:
      'Portal sign-in is for this VaultHost account. There is no customer user-directory product, no OAuth provider pack for your application, and no published monthly active user allowance on this landing.',
  },
  {
    title: 'No customer realtime plane',
    detail:
      'There is no signed-in realtime desk, no published WebSocket hostname for customer apps, and no presence or broadcast product on this landing.',
  },
  {
    title: 'No VaultBase storage stack',
    detail:
      'Account file storage is a separate inventory desk. Saving a database row does not create a customer object store, a public CDN, or a media transform pipeline.',
  },
  {
    title: 'No customer functions runtime',
    detail:
      'There is no VaultBase functions SKU, no customer Deno or TypeScript isolate fleet, and no published cold-start time on this landing.',
  },
];

const FAQS = [
  {
    question: 'Is there a VaultBase SKU I can buy?',
    answer:
      'No. The plan registry has no VaultBase category and no VaultBase plan id. This landing does not sell a free developer pack, a production tier, or a business cluster. Checkout rejects ids that are not published.',
  },
  {
    question: 'Can I create a VaultBase project in the portal today?',
    answer: `No. There is no signed-in VaultBase desk and no project console. Saving a managed-database inventory row does not create a customer backend stack. The shipped desk is ${DB_PORTAL_PATH}.`,
  },
  {
    question: 'Does VaultHost sell operated Postgres, auth, realtime, storage, and functions as one product?',
    answer:
      'No. This landing does not sell that bundle. Paid managed-database plans store PostgreSQL 17 or MySQL 8 inventory until a host is recorded. Auth for your own application, realtime for your own clients, and a functions fleet are not catalog products here.',
  },
  {
    question: 'Does a managed database include vector search or extra extensions as a product?',
    answer:
      'No. db-starter, db-pro, and db-enterprise sell PostgreSQL 17 or MySQL 8 inventory. Host fields appear after assignment. The query runner returns 501 until a PostgreSQL host and credentials are recorded. This landing does not publish a vector extension, a retrieval product, or a compiled extension pack.',
  },
  {
    question: 'When do I get a host, login, and password?',
    answer:
      'Host, port, database name, and username appear on the signed-in desk only after a host is recorded. The desk does not return the password. Credentials appear only after they are delivered to the owning session. This public page never prints a password.',
  },
  {
    question: 'Is there a published connection count, latency, or uptime for a customer backend?',
    answer:
      'No. This landing does not publish a connection ceiling, a millisecond query time, a cold-start figure, a restore window, or an uptime percentage for a customer backend. Those figures are not in the claims registry as VaultBase measurements.',
  },
  {
    question: 'What do the adjacent managed-database plans cost?',
    answer: DB_PLANS.length
      ? DB_PLANS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') +
        `. ${CATALOG_TAX_NOTE} Those SKUs sell database inventory. They are not a VaultBase product.`
      : `Managed-database prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not a VaultBase SKU.`,
  },
  {
    question: 'Can staff design a backend for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not open a VaultBase desk or a live customer backend plane.`
      : 'Staff hours are a quoted retainer. They do not open a VaultBase desk.',
  },
  {
    question: 'How do I ask for backend work that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function ManagedSupabasePage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultBase"
        title={
          <>
            No VaultBase SKU.{' '}
            <span className="text-signal">Managed-db inventory is the shipped path.</span>
          </>
        }
        description="VaultHost does not sell a VaultBase catalog product and does not run a live customer backend of Postgres, auth, realtime, storage, and functions. Paid managed-database plans store PostgreSQL 17 or MySQL 8 inventory until a host is recorded. The query runner returns 501 until a PostgreSQL host and credentials are recorded. The desk does not return the password. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={`${DB_PORTAL_PATH}/`}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open the database desk <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/managed-databases/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Managed DB landing
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">VaultBase plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Host</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Managed DB fields after assignment</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">501</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Until host and credentials are recorded</div>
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
                What ships for VaultBase today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in VaultBase desk, no VaultBase SKU, and no published customer
                backend hostname. This landing maps the paths that do exist: managed-database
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
                  {index === 2 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Database className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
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
              Adjacent managed-database desk: request, host, and 501
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Sign in and open {DB_PORTAL_PATH}. Inventory uses GET and POST {DB_API_PATH}. That is the
              shipped database path. It is not VaultBase.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {DB_FACTS.map((item) => (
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
                <li>Confirm there is no VaultBase plan id. Do not check out a VaultBase SKU that is not published.</li>
                <li>If you need a database record, buy db-starter, db-pro, or db-enterprise and open the database desk.</li>
                <li>Name the instance, choose PostgreSQL 17 or MySQL 8, and wait for a recorded host.</li>
                <li>Copy host, port, database name, and username from the signed-in desk after assignment. The desk does not print the password.</li>
                <li>Do not send SQL from the managed-database desk. The query runner returns 501 until a PostgreSQL host and credentials are recorded.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer.</li>
              </ol>
              <Link href={`${DB_PORTAL_PATH}/`} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the database desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Engines and inventory labels</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {DATABASE_ENGINES.map((engine) => (
                  <li key={engine}>
                    {engine === 'mysql'
                      ? 'MySQL 8 — default port 3306 after a host is recorded.'
                      : 'PostgreSQL 17 — default port 5432 after a host is recorded.'}
                  </li>
                ))}
                {DATABASE_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mt-4">
                Published offices: {OFFICES.map((office) => office.city).join(', ')}. Those cities are
                office records. Region names on a database request are inventory labels. This landing
                does not claim a VaultBase datacenter.
              </p>
              <Link href="/vaulthost/managed-databases/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Managed DB landing <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What this bookmark does not sell
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              A public VaultBase page used to promise a complete customer backend. Those surfaces are
              not catalog products on this deployment.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {NOT_SHIPPED.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not a
              VaultBase product. They sell managed-database inventory or staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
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
                  This SKU is not a VaultBase product. Connection fields appear after a host is recorded.
                  The query runner stays unattached until a PostgreSQL host and credentials are recorded. The desk does not return the password.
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
                  Retainer hours are staff work. They do not open a VaultBase desk or a live customer
                  backend plane.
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

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a customer backend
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

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no VaultBase SKU on this page. Do not check out a VaultBase id that is not in the registry.</li>
                  <li>If you need a database record, buy a managed-database plan and wait for a recorded host.</li>
                  <li>Copy connection fields from the signed-in desk after assignment. Do not expect a password on this public page.</li>
                  <li>Do not treat the 501 query runner as a live SQL console.</li>
                  <li>If a paid service has a problem, open portal support with the service id.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href={`${DB_PORTAL_PATH}/`} className="inline-flex items-center gap-2 text-sm text-signal">
                    Database desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/managed-databases/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Managed DB landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/database/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Connection and query status <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/storage/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Object storage landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/vaultbase-no-baas-sku/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How VaultBase maps to managed-db inventory <ArrowRight className="h-4 w-4" />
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
                  <li>No VaultBase SKU, free developer pack, or invented production tariff is published.</li>
                  <li>No signed-in VaultBase desk, project console, or customer backend API.</li>
                  <li>No customer auth-as-a-service, realtime plane, or functions fleet.</li>
                  <li>No published connection count, query latency, cold-start time, restore window, or uptime percentage.</li>
                  <li>No vector extension, retrieval product, or compiled extension pack as a catalog claim.</li>
                  <li>Managed-database host fields appear only after assignment. The query runner returns 501 until a PostgreSQL host and credentials are recorded.</li>
                  <li>The desk does not return the password. Credentials appear only after delivery to the owning session.</li>
                  <li>A support ticket is a staff thread. It is not a project provisioner.</li>
                  <li>Retainers are staff hours. They do not open a VaultBase desk.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                  <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  <MessageSquare className="inline h-3.5 w-3.5" /> This bookmark stays at {VAULTBASE_PATH}.
                  The shipped purchase path is managed-database inventory.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
