'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { Network, Database, Cable, ArrowRight, Box, ArrowRightLeft } from 'lucide-react';

export default function SAPIntegrationPage() {
  return (
    <main className="v4-page">
      <PageHeroV4
        eyebrow="ERP integration"
        title={<>Connect Existing ERP Records to <span className="text-signal">The Rest of the Business</span></>}
        description="We build integrations between an existing ERP and modern SaaS apps, custom frontends, and data platforms. Vendor product names are not listed on this page."
      />

      <section className="v4-section">
        <div className="container mx-auto px-4 md:px-8">
          <ScrollReveal>
            <div className="text-center max-w-3xl mx-auto mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-text-primary-v4 mb-6">Integration types</h2>
              <p className="text-text-secondary-v4 text-lg">Data flows are designed around the records you already keep.</p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { title: 'Core ERP records', desc: 'Finance, inventory, and order data exposed through documented APIs.', icon: Database },
              { title: 'Extension services', desc: 'Side applications that read and write ERP records without copying the whole system.', icon: Network },
              { title: 'Warehouse flows', desc: 'Warehouse events connected to logistics and plant telemetry.', icon: Box },
              { title: 'Planning sync', desc: 'Demand and supply plans shared with forecasting tools.', icon: ArrowRightLeft },
            ].map((type, i) => (
              <ScrollReveal key={i} delay={i * 0.1}>
                <PanelCard className="p-8 h-full flex flex-col justify-between">
                  <div>
                    <type.icon className="w-8 h-8 text-signal mb-4" />
                    <h3 className="text-xl font-bold text-text-primary-v4 mb-3">{type.title}</h3>
                    <p className="text-text-secondary-v4">{type.desc}</p>
                  </div>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface">
        <div className="container mx-auto px-4 md:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <ScrollReveal>
              <h2 className="text-3xl md:text-4xl font-bold text-text-primary-v4 mb-6">Middleware and architecture</h2>
              <p className="text-text-secondary-v4 text-lg mb-8">Point-to-point copies are avoided. Integrations use an API layer you can operate.</p>

              <div className="space-y-6">
                {[
                  { name: 'API-led connectors', desc: 'Documented APIs between ERP records and the systems that consume them.' },
                  { name: 'Event bridges', desc: 'Queue or webhook hand-offs when a record changes.' },
                  { name: 'Custom API gateways', desc: 'Node.js or Go services for low-latency, engagement-specific requirements.' },
                ].map((middleware, i) => (
                  <div key={i} className="flex gap-4">
                    <div className="mt-1">
                      <Cable className="w-6 h-6 text-signal" />
                    </div>
                    <div>
                      <h4 className="text-text-primary-v4 font-semibold text-lg">{middleware.name}</h4>
                      <p className="text-text-secondary-v4">{middleware.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollReveal>

            <ScrollReveal delay={0.2}>
              <div className="v4-panel p-8 md:p-12 border-l-4 border-l-signal">
                <h3 className="text-2xl font-bold text-text-primary-v4 mb-6">Typical integration path</h3>
                <p className="text-sm text-text-secondary-v4 mb-6">A published week-count is not claimed. Sequence below is the usual staff plan.</p>

                <div className="space-y-4 relative before:absolute before:inset-y-0 before:left-3 before:w-0.5 before:bg-signal/20">
                  {[
                    { title: 'Architecture design', desc: 'Map data models and define API contracts.' },
                    { title: 'Development', desc: 'Build connectors and data transformation logic.' },
                    { title: 'UAT and load checks', desc: 'Validate data integrity and system performance.' },
                    { title: 'Go-live', desc: 'Phased rollout with fallback mechanisms.' },
                  ].map((phase, i) => (
                    <div key={i} className="relative pl-10">
                      <div className="absolute left-1.5 top-1.5 w-3.5 h-3.5 rounded-full bg-signal border-4 border-ink" />
                      <h4 className="font-bold text-text-primary-v4">{phase.title}</h4>
                      <p className="text-sm text-text-secondary-v4">{phase.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      <section className="v4-section-sm border-t border-hairline text-center">
        <div className="container mx-auto px-4 md:px-8">
          <ScrollReveal>
            <h2 className="text-3xl font-bold text-text-primary-v4 mb-6">Connect your enterprise data</h2>
            <div className="flex justify-center">
              <Link href="/contact" className="v4-btn-primary">
                Discuss your integration needs
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
}
