'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { MapPin, Phone, Users, Briefcase, Globe, ArrowRight } from 'lucide-react';
import { getOffice } from '@/lib/locations/registry';

const office = getOffice('dubai')!;

export default function DubaiOfficePage() {
  return (
    <main className="v4-page">
      <PageHeroV4
        eyebrow="Dubai Office"
        title={<span>ELSxGlobal Dubai — <span className="text-signal">MEA Gateway</span></span>}
        description={office.focus}
      />

      <section className="v4-section bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-3 gap-8">
          <ScrollReveal className="md:col-span-2">
            <h2 className="text-3xl font-semibold text-text-primary-v4 mb-8">Why Dubai?</h2>
            <div className="space-y-6 text-text-secondary-v4">
              <p>
                Strategically located in the Dubai Internet City / Knowledge Park corridor, this office is our
                gateway for digital programmes across the GCC, Middle East, and Africa.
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

            <div className="mt-8 p-4 bg-ink-surface-2 border border-hairline rounded-lg flex items-start gap-4">
              <Globe className="w-6 h-6 text-signal shrink-0 mt-1" />
              <div>
                <h4 className="text-text-primary-v4 font-medium">Regional Advantages</h4>
                <p className="text-text-secondary-v4 text-sm mt-1">
                  Free Zone adjacency, Arabic-capable project management, and familiarity with GCC data
                  compliance expectations.
                </p>
              </div>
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
                  <p className="font-medium text-text-primary-v4">Address</p>
                  <p className="text-text-secondary-v4 text-sm mt-1">
                    {office.addressLines.map((line) => (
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
                  <p className="text-text-secondary-v4 text-sm mt-1">{office.focus}</p>
                </div>
              </div>

              <div className="flex gap-4">
                <Phone className="w-5 h-5 text-signal shrink-0 mt-1" />
                <div>
                  <p className="font-medium text-text-primary-v4">Contact</p>
                  <p className="text-text-secondary-v4 text-sm mt-1">
                    {office.phones.map((p) => (
                      <span key={p} className="block">
                        {p}
                      </span>
                    ))}
                    <span className="block">{office.email}</span>
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-hairline">
                <Link
                  href="/contact?location=dubai"
                  className="v4-btn-primary rounded-btn w-full justify-center flex items-center gap-2"
                >
                  Contact This Office <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </PanelCard>
          </ScrollReveal>
        </div>
      </section>

      <section className="v4-section-sm bg-ink-surface-2 border-t border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h3 className="text-text-secondary-v4 font-medium mb-6">Nearby Clients Served In</h3>
          <div className="flex flex-wrap justify-center gap-4">
            {office.industries.map((industry) => (
              <span
                key={industry}
                className="px-4 py-2 border border-hairline rounded-full text-sm text-text-primary-v4"
              >
                {industry}
              </span>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
