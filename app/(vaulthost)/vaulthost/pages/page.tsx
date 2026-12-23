'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { GitBranch, Globe, Shield, ArrowRight } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import { PAGES_PORTAL_PATH } from '@/lib/pages/inventory';

export default function VaultPagesPage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultPages"
        title={<>Project inventory for git-backed sites. <span className="text-signal">Not a Pages CDN.</span></>}
        description="Store a project name, git remote, branch, and optional hostname for this account. Creating a project does not publish a preview URL or a global CDN deploy. Builder status is reported on the desk."
      />

      <div className="v4-section-sm border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="text-3xl font-medium text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-sm text-text-muted-v4">Name, remote, hostname</div>
            </div>
            <div>
              <div className="text-3xl font-medium text-text-primary-v4 mb-1">No invented</div>
              <div className="text-sm text-text-muted-v4">Preview URLs</div>
            </div>
            <div>
              <div className="text-3xl font-medium text-text-primary-v4 mb-1">Builder</div>
              <div className="text-sm text-text-muted-v4">Status from a probe</div>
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
              <h2 className="v4-display text-text-primary-v4 mb-4">What VaultPages stores</h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto">
                Framework names are planning notes. The desk does not auto-detect a build or push a site to a global edge.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <GitBranch className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Git inventory</h3>
              <p className="text-text-secondary-v4">Save the repository URL, branch, build command, and output directory. That record is not a finished deploy.</p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Globe className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Hostnames you store</h3>
              <p className="text-text-secondary-v4">A hostname appears only when you save one. The desk does not invent preview URLs when the field is empty.</p>
            </PanelCard>
            <PanelCard className="v4-panel h-full flex flex-col p-6">
              <Shield className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Builder honesty</h3>
              <p className="text-text-secondary-v4">If a builder URL is missing, loopback, or unreachable, the desk says so. A reachable builder is not a global Pages CDN.</p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="v4-section bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="v4-display text-text-primary-v4 mb-6">Setup</h2>
            <ol className="space-y-3 text-text-secondary-v4 list-decimal list-inside">
              <li>Checkout a VaultPages plan in INR.</li>
              <li>Create a project on the portal Pages desk.</li>
              <li>Read builder status and stored deployments before you share a URL.</li>
            </ol>
            <p className="mt-6 text-sm text-text-muted-v4">Questions: {CONTACT.email.support}</p>
            <Link href={`${PAGES_PORTAL_PATH}/`} className="inline-flex items-center gap-2 mt-6 text-sm text-signal">
              Open the Pages desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <PanelCard className="v4-panel p-6">
            <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits</h3>
            <ul className="space-y-2 text-sm text-text-secondary-v4">
              <li>No published under-30-second deploy time or unlimited preview URLs.</li>
              <li>No included edge bandwidth figure or regional PoP count.</li>
              <li>Edge middleware, cookieless analytics, and automatic SSL issuance are not claimed on this landing.</li>
            </ul>
          </PanelCard>
        </div>
      </div>

      <ProductPricingSection
        productId="pages"
        hideComparison
        subtitle="INR from the plan registry. These SKUs sell Pages project inventory, not a published CDN fleet."
      />
    </div>
  );
}
