'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import {
  ArrowRight,
  Database,
  KeyRound,
  ListChecks,
  Lock,
  MapPin,
  Server,
  Shield,
  Terminal,
} from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import {
  DATABASE_ENGINES,
  DATABASE_REGIONS,
  MAX_DATABASE_NAME,
  MIN_DATABASE_NAME,
  catalogPlans,
} from '@/lib/managed-db/inventory';

function formatInr(paise: number) {
  const rupees = Math.trunc(paise / 100);
  const remainder = paise % 100;
  const whole = rupees.toLocaleString('en-IN');
  return remainder ? `₹${whole}.${String(remainder).padStart(2, '0')}` : `₹${whole}`;
}

const PLANS = catalogPlans();

const STATUSES = [
  {
    label: 'Pending host assignment',
    detail:
      'Default after a create request. The row exists on the signed-in account. Host, port, and login stay unpublished until they are recorded.',
  },
  {
    label: 'Provisioning',
    detail:
      'Used when a host string is already stored but the instance is not yet marked active. Connection fields may appear; a live fleet health check is not claimed.',
  },
  {
    label: 'Host recorded',
    detail:
      'Shown only when status is active and a host is stored. The desk then lists host, port, database name, and username if those fields were issued.',
  },
  {
    label: 'Stopped / Error / Deleted',
    detail:
      'Stopped and error stay as inventory states. Delete removes the account record. This landing does not operate failover or restore from those states.',
  },
];

export default function ManagedDatabasesPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="Managed Databases"
        title={
          <>
            Request Postgres or MySQL.{' '}
            <span className="text-signal">Host details after assignment.</span>
          </>
        }
        description="VaultHost keeps a signed-in inventory of database requests on this account. Choose PostgreSQL 17 or MySQL 8, a catalog plan, and an inventory region label. Connection fields appear only after a host is recorded. The query runner stays unattached until a PostgreSQL host and credentials are recorded. Redis, replicas, and point-in-time recovery are not sold on this desk."
      />

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Postgres 17</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">or MySQL 8</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {MIN_DATABASE_NAME}–{MAX_DATABASE_NAME}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Name length</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Pending</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Until a host is recorded</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships on the database desk
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                This product is account inventory with operator assignment. It is a request, list, and
                detail console for PostgreSQL and MySQL records. It is not a live RDS, Cloud SQL, or
                Redis fleet, and it does not publish replica counts or backup windows.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Database className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Create a request</h3>
                <p className="text-text-secondary-v4">
                  After a managed database plan is on the same login, request a name, engine, plan, and
                  inventory region. Names must be {MIN_DATABASE_NAME}–{MAX_DATABASE_NAME} characters of
                  letters, numbers, or hyphens, and unique on the account. The create stays closed with
                  HTTP 402 until that plan is entitled.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <ListChecks className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">List and detail</h3>
                <p className="text-text-secondary-v4">
                  The portal desk lists instances for the signed-in customer only. Open a row to review
                  engine, plan id, catalog storage size, inventory region, status, and connection
                  fields. Empty inventory stays empty. Sample hosts are not invented.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Server className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Pending provisioning</h3>
                <p className="text-text-secondary-v4">
                  A new request is stored as provisioning with host, port, database name, and username
                  unset. Status stays pending host assignment until a real host string is recorded.
                  Marking a row active without a host still displays as provisioning.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Connection after issue</h3>
                <p className="text-text-secondary-v4">
                  Host, port, database name, username, and a password-free URI appear only when a host
                  is stored. Default ports are 5432 for PostgreSQL and 3306 for MySQL when a port was
                  not recorded. The password is never returned by this desk.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Terminal className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Query runner waits for credentials</h3>
                <p className="text-text-secondary-v4">
                  The query action returns HTTP 501 until a PostgreSQL host and credentials are recorded.
                  After that, the signed-in desk can run read-only SELECT. There is no replica console,
                  backup browser, slow-query graph, or index advisor on this product.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Account isolation</h3>
                <p className="text-text-secondary-v4">
                  Reads and writes use the signed-in session. Another tenant cannot list your database
                  rows from the portal. Create and delete pass the Action Gateway confirmation path
                  before the inventory row changes.
                </p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Engines, names, and inventory regions
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Engine choice is PostgreSQL 17 or MySQL 8. Region names on the request are inventory
              labels for assignment, not proof of a replica in that city.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Engines you can request</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {DATABASE_ENGINES.map((engine) => (
                  <li key={engine}>
                    {engine === 'mysql'
                      ? 'MySQL 8 — default port 3306 after a host is recorded.'
                      : 'PostgreSQL 17 — default port 5432 after a host is recorded.'}
                  </li>
                ))}
                <li>Redis, MongoDB, and SQLite-at-the-edge are not engines on this desk.</li>
              </ul>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <div className="flex items-center gap-2 mb-4">
                <MapPin className="w-5 h-5 text-signal" />
                <h3 className="text-xl font-medium text-text-primary-v4">Inventory region labels</h3>
              </div>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {DATABASE_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
                <li>An unknown region value is stored as the Mumbai inventory label.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Statuses you will see
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The desk labels a row from the stored status and whether a host is recorded. These are
              inventory states, not a published uptime SLA.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {STATUSES.map((status) => (
              <PanelCard key={status.label} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{status.label}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{status.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  How to provision
                </h2>
                <ol className="space-y-4 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Sign in on elsxglobal.com. Creates require the same login that owns the plan.</li>
                  <li>
                    Checkout a managed database plan in INR. {CATALOG_TAX_CARD_NOTE}. Catalog prices
                    below come from the plan registry.
                  </li>
                  <li>
                    Open the portal database desk and request a name, PostgreSQL or MySQL, a plan, and
                    an inventory region.
                  </li>
                  <li>
                    Wait while the row stays pending host assignment. Do not expect a password or URI
                    on this public page.
                  </li>
                  <li>
                    When a host is recorded, copy host, port, database name, and username from the
                    signed-in desk. Ask support if a password was issued through credential delivery.
                  </li>
                  <li>
                    Use the SQL page only as a status notice. The query runner stays unattached until a PostgreSQL host and credentials are recorded.
                  </li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link
                    href="/portal/cloud/database/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Open the database desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/database/"
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Connection and query status <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <Lock className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this product</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No Redis SKU, sub-millisecond cache claim, or in-memory cluster on this desk.</li>
                  <li>No published PITR window, WAL archive, or restore-to-the-second workflow.</li>
                  <li>No read replicas, geo failover timer, or multi-AZ topology diagram as a live product.</li>
                  <li>Catalog vCPU, RAM, and storage figures are plan labels, not a live hypervisor report.</li>
                  <li>Passwords are not generated or displayed on the public landing or the desk.</li>
                  <li>
                    List prices stay registry INR. {CATALOG_TAX_NOTE} Data stays on this operator
                    plane.
                  </li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-2xl sm:text-3xl font-bold text-text-primary-v4 text-center mb-4">
            Catalog plans on the desk
          </h2>
          <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-8 text-sm sm:text-base">
            Prices are read from the plan registry. {CATALOG_TAX_NOTE}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6">
                <p className="text-xs uppercase tracking-wider text-text-muted-v4 mb-2">{plan.id}</p>
                <h3 className="text-lg font-medium text-text-primary-v4 mb-1">{plan.name}</h3>
                <p className="text-2xl font-semibold text-text-primary-v4 mb-1">
                  {formatInr(plan.monthlyPaise)}
                  <span className="text-sm font-normal text-text-muted-v4">/mo</span>
                </p>
                <p className="text-xs text-text-muted-v4 mb-3">Monthly cycle. {CATALOG_TAX_CARD_NOTE}</p>
                <p className="text-sm text-text-secondary-v4 mb-4">{plan.storageGb} GB storage label</p>
                <ul className="space-y-2 text-sm text-text-secondary-v4">
                  {plan.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <ProductPricingSection
        productId="database"
        hideComparison
        title="Managed database plans"
        subtitle={`INR from the plan registry. ${CATALOG_TAX_NOTE} These SKUs sell the account database inventory. A live replica fleet, PITR window, and Redis cache are not claimed.`}
      />
    </div>
  );
}
