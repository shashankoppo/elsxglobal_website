'use client';

import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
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
              Published prices live in the plan catalog. A server region chosen at checkout is a label on the order, not a latency measurement.
            </p>
            <Link href="/vaulthost/pricing" className="inline-flex items-center gap-2 mt-5 text-sm text-signal">
              Open pricing <ArrowRight className="h-4 w-4" />
            </Link>
          </PanelCard>
        </div>
      </section>
    </div>
  );
}
