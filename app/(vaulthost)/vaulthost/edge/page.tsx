'use client';

import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { ArrowRight, MapPin } from 'lucide-react';

export default function VaultEdgePage() {
  return (
    <div className="v4-page bg-ink min-h-screen">
      <PageHeroV4
        eyebrow="VaultEdge"
        title={<>Anycast capacity is <span className="text-signal">not published</span></>}
        description="A global anycast network, PoP count, latency, and uptime percentage are not measured on this site. A city list is not a live fleet."
      />

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-6 md:grid-cols-2">
          <PanelCard className="p-8">
            <h2 className="text-xl font-semibold text-text-primary-v4 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-signal" /> Locations
            </h2>
            <p className="text-text-secondary-v4 mt-3 text-sm leading-relaxed">
              No Asia, Europe, Americas, or Africa PoP inventory is published. Names of cities are not shown as operational sites.
            </p>
          </PanelCard>
          <PanelCard className="p-8">
            <h2 className="text-xl font-semibold text-text-primary-v4">What you can buy</h2>
            <p className="text-text-secondary-v4 mt-3 text-sm leading-relaxed">
              VaultCDN Starter and Pro are beta control-plane SKUs. Checkout asks you to confirm that live Anycast push is manual until the adapter is online.
            </p>
            <Link href="/vaulthost/checkout?plan=cdn-starter" className="inline-flex items-center gap-2 mt-5 text-sm text-signal">
              Checkout CDN Starter <ArrowRight className="h-4 w-4" />
            </Link>
          </PanelCard>
        </div>
      </section>

      <ProductPricingSection
        productId="cdn"
        title="VaultCDN beta pricing"
        subtitle="INR billing from the plan registry. These SKUs sell the policy console, not a published PoP fleet."
        hideComparison
      />
    </div>
  );
}
