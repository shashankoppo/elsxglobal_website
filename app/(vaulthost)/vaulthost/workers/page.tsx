'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { Code2, Database, Shield, ArrowRight } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import { MAX_SCRIPT_BYTES, WORKERS_PORTAL_PATH } from '@/lib/workers/inventory';

const SCRIPT_KB = Math.round(MAX_SCRIPT_BYTES / 1024);

export default function VaultWorkersPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultWorkers"
        title={<>Worker inventory on this account. <span className="text-signal">Runtime is reported separately.</span></>}
        description="Store a worker name, planned route, and source, then open /w/<name>/ to run it on this deployment. Saving a script is not a worldwide isolate deploy. Latency, PoP count, and cold-start time are not published."
      />

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Name, route, source</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">{SCRIPT_KB} KB</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Max stored script</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Paid</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Creates need a plan</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Adapter</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Runtime status on the desk</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">What the workers desk does</h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The portal keeps worker inventory for this tenant. A configured workerd adapter may answer a health check. That still does not prove a global isolate fleet.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Code2 className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Stored source</h3>
                <p className="text-text-secondary-v4">Create a worker, paste source up to {SCRIPT_KB} KB, and keep a planned route. Requests to /w/&lt;name&gt;/ run that script on this deployment.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Database className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Account inventory</h3>
                <p className="text-text-secondary-v4">Suspend and resume change inventory status. Logs appear only when rows exist. The desk does not invent request traces or colo maps.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Shield className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Honest runtime</h3>
                <p className="text-text-secondary-v4">If the adapter is missing, loopback, or unreachable, the desk says so. A successful health check is not a worldwide rollout.</p>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="v4-display text-3xl font-bold text-text-primary-v4 mb-6">Setup and next steps</h2>
            <ol className="space-y-3 text-text-secondary-v4 list-decimal list-inside">
              <li>Checkout a Workers plan in INR.</li>
              <li>Open the portal workers desk and save a name, route, and source.</li>
              <li>Read the runtime banner before you treat a route as live.</li>
            </ol>
            <p className="mt-6 text-sm text-text-muted-v4">Questions: {CONTACT.email.support}</p>
            <Link href={`${WORKERS_PORTAL_PATH}/`} className="inline-flex items-center gap-2 mt-6 text-sm text-signal">
              Open the workers desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <PanelCard className="v4-panel p-6">
            <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits</h3>
            <ul className="space-y-2 text-sm text-text-secondary-v4">
              <li>No published zero cold starts, V8 isolate fleet, or global PoP map.</li>
              <li>No native KV, storage, or SQL bindings claimed from this landing.</li>
              <li>Cron, WebSocket, and multi-language isolate runtimes are not sold as live here.</li>
            </ul>
          </PanelCard>
        </div>
      </div>

      <ProductPricingSection
        productId="workers"
        hideComparison
        subtitle="INR from the plan registry. These SKUs sell worker inventory. Runtime availability is reported on the desk."
      />
    </div>
  );
}
