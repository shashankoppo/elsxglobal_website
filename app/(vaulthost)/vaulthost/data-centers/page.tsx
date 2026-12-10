'use client';

import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';

export default function DataCentersPage() {
  return (
    <div className="v4-page pb-32">
      <PageHeroV4
        eyebrow="Infrastructure"
        eyebrowIcon="globe"
        title={<>Facility directory is <span className="text-signal">not published</span></>}
        description="VaultHost does not publish a measured PoP list, tier rating, transit provider, latency figure, or uptime percentage. Checkout can label a server region. That label is not a probe."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link href="/vaulthost/pricing" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium">
            View published plans <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/contact" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium">
            Ask about a facility
          </Link>
        </div>
      </PageHeroV4>

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-5 md:grid-cols-3">
          <PanelCard className="p-6">
            <MapPin className="h-5 w-5 text-signal mb-3" />
            <h2 className="text-lg font-semibold text-text-primary-v4">No live directory</h2>
            <p className="text-sm text-text-secondary-v4 mt-2">
              Cities, airport codes, power design, internet exchanges, and carrier names are omitted until a verified inventory is published.
            </p>
          </PanelCard>
          <PanelCard className="p-6">
            <h2 className="text-lg font-semibold text-text-primary-v4">No looking glass</h2>
            <p className="text-sm text-text-secondary-v4 mt-2">
              Ping output is shown only when a probe exists. This page does not simulate round-trip time.
            </p>
          </PanelCard>
          <PanelCard className="p-6">
            <h2 className="text-lg font-semibold text-text-primary-v4">Security wording</h2>
            <p className="text-sm text-text-secondary-v4 mt-2">
              The programme is described as ISO 27001-aligned where that phrase is used. A certification, SOC report, or facility audit is not claimed here.
            </p>
          </PanelCard>
        </div>
      </section>
    </div>
  );
}
