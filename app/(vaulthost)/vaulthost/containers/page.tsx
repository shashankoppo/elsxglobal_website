'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { Container, Shield, ArrowRight } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';

export default function VaultContainersPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultContainers"
        title={<>Namespace inventory. <span className="text-signal">No live cluster fleet.</span></>}
        description="Store namespace and workload names for this signed-in account. Replica counts, pod logs, CPU, and memory are not published. Scale, restart, and log tail stay unavailable until an orchestrator is attached."
      />

      <div className="v4-section-sm border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="text-3xl font-medium text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-sm text-text-muted-v4">Namespaces and workloads</div>
            </div>
            <div>
              <div className="text-3xl font-medium text-text-primary-v4 mb-1">No fleet</div>
              <div className="text-sm text-text-muted-v4">Orchestrator reported</div>
            </div>
            <div>
              <div className="text-3xl font-medium text-text-primary-v4 mb-1">Images</div>
              <div className="text-sm text-text-muted-v4">References you store</div>
            </div>
            <div>
              <div className="text-3xl font-medium text-text-primary-v4 mb-1">Paid</div>
              <div className="text-sm text-text-muted-v4">Creates need a plan</div>
            </div>
          </div>
        </div>
      </div>

      <div className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-16">
              <h2 className="v4-display text-text-primary-v4 mb-4">What the containers desk stores</h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
                This product is account inventory. It is not a managed cluster product, GPU node pools, or a private registry with live pulls.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Container className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Namespaces</h3>
              <p className="text-text-secondary-v4">Create a namespace name and keep it on the signed-in account. Empty inventory stays empty.</p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Workloads</h3>
              <p className="text-text-secondary-v4">Record a workload name and image reference. Stored replica fields are inventory, not a live pod count.</p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Shield className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Orchestrator status</h3>
              <p className="text-text-secondary-v4">The desk states when no orchestrator is attached. A loopback probe is not a production cluster.</p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="v4-section bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="v4-display text-text-primary-v4 mb-6">Setup</h2>
            <ol className="space-y-3 text-text-secondary-v4 list-decimal list-inside">
              <li>Checkout a VaultContainers plan in INR.</li>
              <li>Create a namespace on the portal containers desk.</li>
              <li>Add workload inventory. Do not expect kubectl credentials from this landing.</li>
            </ol>
            <p className="mt-6 text-sm text-text-muted-v4">Questions: {CONTACT.email.support}</p>
            <Link href="/portal/cloud/containers/" className="inline-flex items-center gap-2 mt-6 text-sm text-signal">
              Open the containers desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <PanelCard className="v4-panel p-6">
            <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits</h3>
            <ul className="space-y-2 text-sm text-text-secondary-v4">
              <li>No live k3s, managed control plane, or 0-to-1000 pod autoscaling.</li>
              <li>No GPU node catalog, GitOps install, or multi-region cluster claim.</li>
              <li>No published container uptime percentage on this page.</li>
            </ul>
          </PanelCard>
        </div>
      </div>

      <ProductPricingSection
        productId="containers"
        hideComparison
        subtitle="INR from the plan registry. These SKUs sell container inventory. A live orchestrator is not claimed on this page."
      />
    </div>
  );
}
