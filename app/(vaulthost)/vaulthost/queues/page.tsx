'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Inbox, Shield, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';

export default function QueuesPage() {
  return (
    <div className="v4-page">
      <PageHeroV4
        eyebrow="VaultQueues"
        title={<>Queue inventory on this account. <span className="text-signal">Broker reported separately.</span></>}
        description="Store queue names, length limits, and optional dead-letter names for this signed-in account. Publish, consume, and purge stay unavailable until a broker is attached. Throughput and consumer lag are not published."
      />

      <section className="v4-section-sm border-b border-hairline bg-ink-surface-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="text-3xl font-semibold text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-sm text-text-muted-v4">Queue names on the account</div>
            </div>
            <div>
              <div className="text-3xl font-semibold text-text-primary-v4 mb-1">Rows</div>
              <div className="text-sm text-text-muted-v4">Only when stored</div>
            </div>
            <div>
              <div className="text-3xl font-semibold text-text-primary-v4 mb-1">No broker</div>
              <div className="text-sm text-text-muted-v4">Default on this desk</div>
            </div>
            <div>
              <div className="text-3xl font-semibold text-text-primary-v4 mb-1">Paid</div>
              <div className="text-sm text-text-muted-v4">Creates need a plan</div>
            </div>
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-text-primary-v4 text-center mb-16">What the queues desk stores</h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <PanelCard className="h-full bg-ink-surface-2 p-6">
              <Inbox className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Named queues</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">Create a queue, set a max length, and optionally name a dead-letter queue. Empty inventory stays empty.</p>
            </PanelCard>
            <PanelCard className="h-full bg-ink-surface-2 p-6">
              <Shield className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Message rows</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">Stored rows, when they exist, are inventory. They are not proof of delivery, retries, or lag.</p>
            </PanelCard>
            <PanelCard className="h-full bg-ink-surface-2 p-6">
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Honest broker status</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">The desk states that no live broker is attached. It does not invent exactly-once delivery or a publish latency figure.</p>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="v4-display text-text-primary-v4 mb-6">Setup</h2>
            <ol className="space-y-3 text-text-secondary-v4 list-decimal list-inside">
              <li>Checkout a VaultQueues plan in INR.</li>
              <li>Create a queue on the portal desk.</li>
              <li>Treat publish and consume as closed until the desk reports a broker.</li>
            </ol>
            <p className="mt-6 text-sm text-text-muted-v4">Questions: {CONTACT.email.support}</p>
            <Link href="/portal/cloud/queues/" className="inline-flex items-center gap-2 mt-6 text-sm text-signal">
              Open the queues desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <PanelCard className="h-full bg-ink p-6">
            <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Limits</h3>
            <ul className="space-y-2 text-sm text-text-secondary-v4">
              <li>No exactly-once, FIFO, or under-50ms publish claim.</li>
              <li>No Workers consumer that auto-scales on backlog.</li>
              <li>Delay queues, batch size 100, and 42-day visibility are not sold as live here.</li>
            </ul>
          </PanelCard>
        </div>
      </section>

      <ProductPricingSection
        productId="queues"
        hideComparison
        subtitle="INR from the plan registry. These SKUs sell queue inventory. A live broker is not claimed on this page."
      />
    </div>
  );
}
