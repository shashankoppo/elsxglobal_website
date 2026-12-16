'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { MapPin, Phone, Users, Briefcase, Globe, ArrowRight } from 'lucide-react';
import { getOffice } from '@/lib/locations/registry';

const office = getOffice('singapore')!;

export default function SingaporeOfficePage() {
  return (
    <main className="v4-page">
      <PageHeroV4
        eyebrow="Singapore"
        title={
          <span>
            ELSxGlobal Singapore — <span className="text-signal">APAC advisory</span>
          </span>
        }
        description={office.focus}
      />

      <section className="v4-section bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-8">
          <ScrollReveal className="md:col-span-2">
            <h2 className="text-3xl font-semibold text-text-primary-v4 mb-8">Why Singapore?</h2>
            <div className="space-y-6 text-text-secondary-v4">
              <p>
                Singapore is our APAC advisory coverage for regional programmes. Engineering and VaultHost
                fulfillment remain India-first; compute PoPs outside India are quote-only until nodes are live.
              </p>
              <p>{office.visitPolicy}</p>
            </div>

            <h3 className="text-xl font-medium text-text-primary-v4 mt-12 mb-6">Services Offered Here</h3>
            <div className="grid grid-cols-2 gap-4">
              {office.services.map((service) => (
                <div key={service} className="flex items-center gap-2 text-text-secondary-v4">
                  <Briefcase className="w-4 h-4 text-signal shrink-0" />
                  <span>{service}</span>
                </div>
              ))}
            </div>
          </ScrollReveal>

          <ScrollReveal delay={100}>
            <PanelCard className="p-6 space-y-4 sticky top-24">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-signal shrink-0 mt-0.5" />
                <div className="text-sm text-text-secondary-v4 space-y-1">
                  {office.addressLines.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3 text-sm text-text-secondary-v4">
                <Phone className="w-4 h-4 text-signal" />
                <span>{office.phones[0]}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-text-secondary-v4">
                <Users className="w-4 h-4 text-signal" />
                <span>{office.timezone}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-text-secondary-v4">
                <Globe className="w-4 h-4 text-signal" />
                <span>{office.email}</span>
              </div>
              <Link
                href="/contact?intent=quote&product=singapore"
                className="v4-btn-primary rounded-btn inline-flex items-center gap-2 text-sm w-full justify-center mt-2"
              >
                Request APAC quote <ArrowRight className="w-4 h-4" />
              </Link>
            </PanelCard>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
}
