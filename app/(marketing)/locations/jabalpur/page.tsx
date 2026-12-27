'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { MapPin, Phone, Users, Briefcase, ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';

const HQ = {
  city: 'Jabalpur',
  region: 'Madhya Pradesh',
  country: 'India',
  focus: 'Registered office for ELSxGlobal and EvolucentSphere delivery',
  addressLines: [CONTACT.company.legal, 'Jabalpur, Madhya Pradesh, India'],
  services: ['Registered office', 'Client contracting', 'Support routing'],
  phones: [CONTACT.phone.primary, CONTACT.phone.secondary],
  email: CONTACT.email.general,
};

export default function JabalpurOfficePage() {
  return (
    <main className="v4-page">
      <PageHeroV4
        eyebrow="Jabalpur registered office"
        title={<span>ELSxGlobal Jabalpur — <span className="text-signal">Registered office</span></span>}
        description={HQ.focus}
      />

      <section className="v4-section bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-8">
          <ScrollReveal className="md:col-span-2">
            <h2 className="text-3xl font-semibold text-text-primary-v4 mb-8">Registered office</h2>
            <div className="space-y-6 text-text-secondary-v4">
              <p>
                EvolucentSphere and ELSxGlobal keep the registered office in Jabalpur, Madhya Pradesh. Contracting and
                support routing start here. Visits are by appointment.
              </p>
              <p>Registered-office visits by appointment via support.</p>
            </div>

            <h3 className="text-xl font-medium text-text-primary-v4 mt-12 mb-6">Services Offered Here</h3>
            <div className="grid grid-cols-2 gap-4">
              {HQ.services.map((service) => (
                <div key={service} className="flex items-center gap-2 text-text-secondary-v4">
                  <Briefcase className="w-4 h-4 text-signal shrink-0" />
                  <span>{service}</span>
                </div>
              ))}
            </div>
          </ScrollReveal>

          <ScrollReveal delay={0.1}>
            <PanelCard className="p-6 border border-hairline flex flex-col gap-6 sticky top-24">
              <h3 className="text-xl font-semibold text-text-primary-v4 border-b border-hairline pb-4">
                Office Details
              </h3>

              <div className="flex gap-4">
                <MapPin className="w-5 h-5 text-signal shrink-0 mt-1" />
                <div>
                  <p className="font-medium text-text-primary-v4">Location</p>
                  <p className="text-text-secondary-v4 text-sm mt-1">
                    {HQ.addressLines.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <Users className="w-5 h-5 text-signal shrink-0 mt-1" />
                <div>
                  <p className="font-medium text-text-primary-v4">Focus</p>
                  <p className="text-text-secondary-v4 text-sm mt-1">{HQ.focus}</p>
                </div>
              </div>

              <div className="flex gap-4">
                <Phone className="w-5 h-5 text-signal shrink-0 mt-1" />
                <div>
                  <p className="font-medium text-text-primary-v4">Contact</p>
                  <p className="text-text-secondary-v4 text-sm mt-1">
                    {HQ.phones.map((p) => (
                      <span key={p} className="block">
                        {p}
                      </span>
                    ))}
                    <span className="block">{HQ.email}</span>
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-hairline">
                <Link
                  href="/contact?location=jabalpur"
                  className="v4-btn-primary rounded-btn w-full justify-center flex items-center gap-2"
                >
                  Contact This Office <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </PanelCard>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
}
