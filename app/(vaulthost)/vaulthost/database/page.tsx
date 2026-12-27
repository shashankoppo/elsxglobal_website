'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { ArrowRight, Database, KeyRound, Terminal, Shield } from 'lucide-react';
import { D1SQLConsole } from '@/components/vaulthost/interactive/D1SQLConsole';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';

export default function VaultDatabaseSqlPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="Database SQL"
        title={
          <>
            Connection fields after issue.{' '}
            <span className="text-signal">No query on this page.</span>
          </>
        }
        description="This URL is the public SQL companion to the managed database inventory. Host, port, and username appear on the signed-in desk only after they are recorded. The query runner returns HTTP 501 until a PostgreSQL host and credentials are recorded. Replica counts, time-travel reads, and edge SQLite are not published."
      />

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Desk</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Signed-in inventory</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">After host</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Connection fields</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">501</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Query runner absent</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No secret</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Password not returned</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                How connection and SQL work today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Request the instance on the managed databases product. Use this page to understand
                which connection fields the desk will show, and why a SQL console is not offered here.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Database className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Same inventory</h3>
                <p className="text-text-secondary-v4">
                  PostgreSQL 17 and MySQL 8 requests live on the portal database desk. This landing
                  does not create a separate edge SQLite project or bind Workers to a database.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <KeyRound className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Issued connection fields</h3>
                <p className="text-text-secondary-v4">
                  Until a host is recorded, the desk withholds host, port, and URI. After issue it
                  shows host, port, database name, username, and a URI without a password. Copy those
                  values only inside the signed-in session.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Terminal className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Query runner waits for credentials</h3>
                <p className="text-text-secondary-v4">
                  The desk query action returns 501 until a PostgreSQL host and credentials are recorded.
                  After that, the signed-in desk can run read-only SELECT. Sample rows, millisecond timings,
                  ORM playgrounds, backups, and replicas are not shown.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Password handling</h3>
                <p className="text-text-secondary-v4">
                  The desk states that the password is not returned. Credentials, when issued, follow
                  operator delivery rather than a generate-on-this-screen flow.
                </p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Next steps</h3>
                <ol className="text-text-secondary-v4 text-sm space-y-2 list-decimal list-inside">
                  <li>Review engines, statuses, and limits on the managed databases landing.</li>
                  <li>Checkout a db-starter, db-pro, or db-enterprise plan in INR.</li>
                  <li>Request the instance on the portal database desk.</li>
                  <li>Connect from your application after a host is recorded.</li>
                </ol>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-text-secondary-v4 text-sm space-y-2">
                  <li>No global SQLite, edge replica map, or 30-day time travel.</li>
                  <li>No HTTP SQL API for anonymous clients.</li>
                  <li>No published query latency or ORM certification on this page.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-10">
              <span className="v4-readout text-[11px] font-semibold uppercase tracking-widest text-signal px-3 py-1 rounded-full border border-signal/30 bg-signal/5">
                SQL status
              </span>
              <h2 className="mt-3 text-3xl sm:text-4xl font-bold v4-display text-text-primary-v4">
                No query is run on this page
              </h2>
              <p className="mt-2 text-text-secondary-v4 max-w-xl mx-auto text-sm sm:text-base">
                Sample rows and timings are not shown. Open the portal after a host has been recorded.
              </p>
            </div>
          </ScrollReveal>
          <D1SQLConsole />
          <p className="mt-8 text-sm text-text-muted-v4 text-center">
            Questions: {CONTACT.email.support}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-4">
            <Link href="/vaulthost/managed-databases/" className="inline-flex items-center gap-2 text-sm text-signal">
              Managed databases landing <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/portal/cloud/database/" className="inline-flex items-center gap-2 text-sm text-signal">
              Open the database desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <ProductPricingSection
        productId="database"
        hideComparison
        title="Same managed database plans"
        subtitle="INR from the plan registry. Checkout uses db-starter, db-pro, and db-enterprise. This page does not sell a separate edge SQL SKU."
      />
    </div>
  );
}
