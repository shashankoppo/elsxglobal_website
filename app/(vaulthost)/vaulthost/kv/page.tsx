'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { Database, Key, Clock, Layers, Shield, ArrowRight } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import { MAX_KEY_LENGTH, MAX_VALUE_BYTES, MAX_TTL_SECONDS } from '@/lib/kv/keys';

const VALUE_KB = Math.round(MAX_VALUE_BYTES / 1024);
const TTL_DAYS = Math.round(MAX_TTL_SECONDS / (24 * 60 * 60));

export default function VaultKVPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultKV"
        title={<>Account key-value inventory. <span className="text-signal">Not edge KV.</span></>}
        description="Create namespaces, store keys, and set optional TTL on this signed-in VaultHost account. Values live in the platform inventory. Read latency, global replication, and Workers bindings are not published."
      />

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Account</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Tenant-scoped namespaces</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{VALUE_KB} KB</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Max value size</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{MAX_KEY_LENGTH}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Max key length</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Optional</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">TTL on stored keys</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">What the KV desk stores</h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                VaultKV is inventory CRUD for application config, session tokens, and feature flags you keep on this account. It is not a globally replicated edge store.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Database className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Namespaces</h3>
                <p className="text-text-secondary-v4">Create named namespaces after a KV plan is on the account. Empty inventory stays empty. The desk does not invent sample keys.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Key className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Keys and values</h3>
                <p className="text-text-secondary-v4">Put, read, list, and delete string values. Keys may be up to {MAX_KEY_LENGTH} characters. Values are capped at {VALUE_KB} KB UTF-8.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Clock className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">TTL</h3>
                <p className="text-text-secondary-v4">Optional expiry uses the stored expires_at field. TTL may be set up to {TTL_DAYS} days. Expired rows are inventory records, not an edge cache eviction SLA.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Account isolation</h3>
                <p className="text-text-secondary-v4">Each namespace belongs to the signed-in customer. Another tenant cannot list your keys from the portal desk.</p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-6">Setup and next steps</h2>
                <ol className="space-y-4 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Checkout a VaultKV plan in INR. Creates stay closed until that plan is on the account.</li>
                  <li>Open the portal KV desk and create a namespace.</li>
                  <li>Store keys from the console. Copy values only inside your signed-in session.</li>
                  <li>Ask sales if you need a later edge runtime. This page does not sell Workers bindings.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Questions: {CONTACT.email.support}
                </p>
                <Link href="/portal/cloud/kv/" className="inline-flex items-center gap-2 mt-6 text-sm text-signal">
                  Open the KV desk <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <Layers className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this product</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>Not a globally replicated edge KV, and not a published latency map.</li>
                  <li>Not a native binding inside a live Workers isolate fleet.</li>
                  <li>Bulk Worker APIs and JSON helpers on this marketing page are not a live SDK demo.</li>
                  <li>INR billing and GST follow the plan registry at checkout.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <ProductPricingSection
        productId="kv"
        hideComparison
        subtitle="INR from the plan registry. These SKUs sell the account KV console, not a published edge replica fleet."
      />
    </div>
  );
}
