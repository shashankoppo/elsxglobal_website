'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { Database, HardDrive, Lock, MapPin, ArrowRight } from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import { MAX_OBJECT_BYTES } from '@/lib/storage/objectKeys';

const MAX_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));

export default function VaultStoragePage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="Object Storage"
        title={<>This deployment’s file store. <span className="text-signal">Account scoped.</span></>}
        description="Create buckets, upload objects, and download them from the signed-in portal. Bytes sit on this deployment’s platform file store unless an object-store adapter is configured. A global CDN, published egress schedule, and anycast replica map are not claimed."
      />

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Portal</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Upload and download</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">{MAX_MB} MB</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Max object size</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Labels</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Region names are inventory</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Owner</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Signed-in account only</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">How storage works today</h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The storage desk lists buckets and objects for this account. Adapter status is reported on the desk: platform file store by default, or a configured S3-compatible adapter when the operator set one.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <ScrollReveal>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <HardDrive className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Platform file store</h3>
                <p className="text-text-secondary-v4">Default uploads write to this deployment and are served only to the signed-in owner. A public S3 endpoint is not published in that mode.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.1}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Database className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Optional object-store adapter</h3>
                <p className="text-text-secondary-v4">When the operator configures a non-loopback object-store endpoint, portal upload writes there. That is still not a global CDN.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <MapPin className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Region labels</h3>
                <p className="text-text-secondary-v4">Mumbai, Frankfurt, and Virginia names on a bucket are inventory labels. They are not proof of a replica in that city.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.3}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <Lock className="w-8 h-8 text-signal mb-4" />
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Owner access</h3>
                <p className="text-text-secondary-v4">List, upload, download, and delete stay on the signed-in account. Empty buckets stay empty. The desk does not invent sample files.</p>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.4}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Setup</h3>
                <ol className="text-text-secondary-v4 text-sm space-y-2 list-decimal list-inside">
                  <li>Checkout a storage plan in INR.</li>
                  <li>Open the portal storage desk and create a bucket.</li>
                  <li>Upload objects up to {MAX_MB} MB from the console.</li>
                </ol>
              </PanelCard>
            </ScrollReveal>
            <ScrollReveal delay={0.5}>
              <PanelCard className="v4-panel h-full flex flex-col p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-text-secondary-v4 text-sm space-y-2">
                  <li>No published zero-egress tariff or anycast stream.</li>
                  <li>No 11-nines durability SLA on this page.</li>
                  <li>Lifecycle rules, public CORS editors, and multi-region replication are not claimed here.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>

          <p className="mt-10 text-sm text-text-muted-v4 text-center">Questions: {CONTACT.email.support}</p>
          <div className="mt-4 text-center">
            <Link href="/portal/cloud/storage/" className="inline-flex items-center gap-2 text-sm text-signal">
              Open the storage desk <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <ProductPricingSection
        productId="storage"
        hideComparison
        subtitle="INR from the plan registry. These SKUs sell the account storage desk for this deployment."
      />
    </div>
  );
}
