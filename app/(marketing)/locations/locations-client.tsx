'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin, Mail, Phone, Globe } from 'lucide-react';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { listOffices } from '@/lib/locations/registry';
import { DEPLOY_REGIONS } from '@/lib/international/deploy-regions';

export default function LocationsPage() {
  const offices = listOffices();
  const roadmapRegions = DEPLOY_REGIONS.filter((r) => r.status === 'roadmap');

  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <PageHeroV4
        title="India-first delivery, global customers"
        description="Offices and advisory coverage from lib/locations — contact channels always from lib/contact. Compute PoPs outside India are quote-only until nodes are live."
        eyebrow="Our Locations"
      />

      <ScrollReveal>
        <section className="v4-section border-b border-hairline">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="v4-display text-2xl font-bold mb-8 text-text-primary-v4 flex items-center gap-2">
              <Globe className="text-signal w-6 h-6" /> Office registry
            </h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              <PanelCard className="p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xl font-bold text-text-primary-v4">Jabalpur, India</h3>
                  <MapPin className="w-5 h-5 text-signal shrink-0" />
                </div>
                <p className="text-sm text-text-secondary-v4">Registered office for ELSxGlobal and EvolucentSphere delivery</p>
                <p className="text-xs text-text-muted-v4">{CONTACT.company.legal} · Jabalpur, Madhya Pradesh, India</p>
                <div className="flex items-center gap-2 text-xs text-text-secondary-v4">
                  <Phone className="w-3.5 h-3.5" /> {CONTACT.phone.primary}
                </div>
                <div className="flex items-center gap-2 text-xs text-text-secondary-v4">
                  <Mail className="w-3.5 h-3.5" /> {CONTACT.email.general}
                </div>
                <Link href="/locations/jabalpur/" className="text-sm text-signal inline-flex items-center gap-1 mt-auto">
                  Office details <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </PanelCard>
              {offices.map((office) => (
                <PanelCard key={office.id} className="p-6 flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xl font-bold text-text-primary-v4">
                      {office.city}, {office.country}
                    </h3>
                    <MapPin className="w-5 h-5 text-signal shrink-0" />
                  </div>
                  <p className="text-sm text-text-secondary-v4">{office.focus}</p>
                  <p className="text-xs text-text-muted-v4">{office.addressLines.join(' · ')}</p>
                  <div className="flex items-center gap-2 text-xs text-text-secondary-v4">
                    <Phone className="w-3.5 h-3.5" /> {office.phones[0]}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-text-secondary-v4">
                    <Mail className="w-3.5 h-3.5" /> {office.email}
                  </div>
                  <Link
                    href={`/locations/${office.id === 'bangalore' ? 'bangalore' : office.id}/`}
                    className="text-sm text-signal inline-flex items-center gap-1 mt-auto"
                  >
                    Office details <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </PanelCard>
              ))}
            </div>
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="v4-section">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl font-bold mb-4">Deploy regions (honest status)</h2>
            <p className="text-sm text-text-secondary-v4 mb-6 max-w-2xl">
              Self-serve checkout only offers India GA regions. Roadmap regions require a sales quote — we do
              not sell fake PoPs.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {DEPLOY_REGIONS.filter((r) => r.status === 'ga' || r.status === 'advisory').map((r) => (
                <PanelCard key={r.id} className="p-4">
                  <p className="font-semibold text-text-primary-v4">{r.label}</p>
                  <p className="text-xs uppercase tracking-wider text-signal mt-1">{r.status}</p>
                  <p className="text-xs text-text-secondary-v4 mt-2">{r.description}</p>
                </PanelCard>
              ))}
              {roadmapRegions.map((r) => (
                <PanelCard key={r.id} className="p-4 opacity-90">
                  <p className="font-semibold text-text-primary-v4">{r.label}</p>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground mt-1">roadmap</p>
                  <p className="text-xs text-text-secondary-v4 mt-2">{r.description}</p>
                  <Link
                    href={`/contact?intent=quote&product=region-${r.id}`}
                    className="text-xs text-signal underline mt-2 inline-block"
                  >
                    Request quote
                  </Link>
                </PanelCard>
              ))}
            </div>
            <p className="text-xs text-text-muted-v4 mt-8">
              Support: {CONTACT.email.support} · {CONTACT.phone.primary}
            </p>
          </div>
        </section>
      </ScrollReveal>
    </main>
  );
}
