'use client';

import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { Key, Activity, ShieldCheck, ArrowRight } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import { AI_KEY_PREFIX, AI_PORTAL_PATH, AI_PUBLIC_CHAT_PATH, MAX_AI_KEYS } from '@/lib/ai/gatewayDesk';

export default function AIGatewayPage() {
  return (
    <div className="v4-page">
      <PageHeroV4
        eyebrow="VaultAI Gateway"
        title={<>Account keys and a probed runtime. <span className="text-signal">Not a cache story.</span></>}
        description="Issue VaultAI keys on this account, review usage records, and send completions only when the configured gateway answers. LiteLLM is optional and is not in the default stack. Cache savings and a separate public AI hostname are not published."
      />

      <section className="py-8 sm:py-12 border-b border-hairline bg-ink-surface-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{MAX_AI_KEYS}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Keys per account</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Once</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Secret shown at create</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Probe</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Runtime status is live or closed</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Meters</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">ai_tokens usage records</div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">What ships on the AI desk</h2>
              <p className="text-text-secondary-v4 text-base sm:text-lg max-w-2xl mx-auto">
                Completions stay closed until an operator configures the gateway URL and key and the health probe succeeds. This landing does not simulate model answers.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <PanelCard className="h-full bg-ink p-6">
              <Key className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Account keys</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">
                Keys use the {AI_KEY_PREFIX} prefix. The full secret is shown once. Later lists show only a prefix. You may keep up to {MAX_AI_KEYS} keys.
              </p>
            </PanelCard>
            <PanelCard className="h-full bg-ink p-6">
              <Activity className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Honest runtime</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">
                The desk reports unconfigured, unreachable, rejected, or operational from a live probe. Empty model lists stay empty. Fake provider health is not drawn.
              </p>
            </PanelCard>
            <PanelCard className="h-full bg-ink p-6">
              <ShieldCheck className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Usage, not savings</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">
                Spend is summed from this account’s usage records when they exist. A cache-hit rate or cost-reduction percentage is not published.
              </p>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">Setup</h2>
            <ol className="space-y-4 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
              <li>Checkout an AI Gateway plan in INR after you confirm beta scope.</li>
              <li>Open the portal AI desk and mint a key. Store the secret immediately.</li>
              <li>Call <code className="text-signal bg-ink-surface-2 px-1 rounded">{AI_PUBLIC_CHAT_PATH}</code> on this deployment with that key. Completions still need a successful gateway probe.</li>
              <li>Use the session playground only when the probe is operational. Failed routes do not invent answers.</li>
            </ol>
            <p className="mt-6 text-sm text-text-muted-v4">Questions: {CONTACT.email.support}</p>
            <Link href={`${AI_PORTAL_PATH}/`} className="inline-flex items-center gap-2 mt-6 text-sm text-signal">
              Open the AI desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <PanelCard className="p-6">
            <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Limits</h3>
            <ul className="space-y-3 text-sm text-text-secondary-v4">
              <li>No published semantic cache, proxy-overhead figure, or 15-provider catalog on this page.</li>
              <li>No automatic failover SLA and no published AI uptime percentage.</li>
              <li>LiteLLM is optional. An unset gateway URL keeps completions closed.</li>
              <li>The public chat path is this app, not a separate global edge hostname.</li>
            </ul>
          </PanelCard>
        </div>
      </section>

      <ProductPricingSection
        productId="ai-gateway"
        hideComparison
        subtitle="INR from the plan registry. These SKUs sell the account AI desk. Completions require a configured gateway."
      />
    </div>
  );
}
