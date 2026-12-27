'use client';

import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import Link from 'next/link';
import { Cloud, Users, BarChart, Code, Database, ArrowRight } from 'lucide-react';

export default function SalesforcePage() {
  return (
    <main className="v4-page">
      <PageHeroV4
        eyebrow="CRM customization"
        title={<>A CRM That Matches <span className="text-signal">How You Sell</span></>}
        description="We customize, integrate, and extend customer-relationship systems so sales, service, and marketing records follow your process. Vendor product names are not listed on this page."
      />

      <section className="v4-section bg-ink-surface">
        <div className="container mx-auto px-4 md:px-8">
          <ScrollReveal>
            <div className="text-center max-w-3xl mx-auto mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-text-primary-v4 mb-6">CRM delivery</h2>
              <p className="text-text-secondary-v4 text-lg">Implementation, custom objects, integrations, and data migration scoped per engagement.</p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { title: 'Sales pipeline', desc: 'Lead routing, opportunity tracking, and forecasting.', icon: Cloud },
              { title: 'Service desk', desc: 'Case handling, knowledge base, and field-service records.', icon: Users },
              { title: 'Marketing records', desc: 'Journeys, segmentation, and campaign reporting.', icon: BarChart },
              { title: 'Custom development', desc: 'Custom objects, automations, and screens that standard configuration does not cover.', icon: Code },
              { title: 'Data migration', desc: 'Extraction, transformation, and load into the target CRM.', icon: Database },
              { title: 'Integrations', desc: 'Connect CRM records to ERP, billing, and internal tools.', icon: Cloud },
            ].map((service, i) => (
              <ScrollReveal key={i} delay={i * 0.1}>
                <PanelCard className="p-8 h-full">
                  <service.icon className="w-8 h-8 text-signal mb-4" />
                  <h3 className="text-xl font-bold text-text-primary-v4 mb-3">{service.title}</h3>
                  <p className="text-text-secondary-v4">{service.desc}</p>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="container mx-auto px-4 md:px-8">
          <div className="max-w-4xl mx-auto v4-panel p-8 md:p-12 text-center border-t-4 border-t-signal">
            <ScrollReveal>
              <h2 className="text-3xl md:text-4xl font-bold text-text-primary-v4 mb-6">Delivery notes</h2>
              <p className="text-text-secondary-v4 text-lg mb-4">
                Work is scoped per engagement. A published vendor-certification claim, project count, or ROI percentage is not listed on this page.
              </p>
            </ScrollReveal>
          </div>
        </div>
      </section>

      <section className="v4-section-sm bg-ink-surface border-t border-hairline text-center">
        <div className="container mx-auto px-4 md:px-8">
          <ScrollReveal>
            <h2 className="text-3xl font-bold text-text-primary-v4 mb-6">Scope a CRM review</h2>
            <div className="flex justify-center">
              <Link href="/contact" className="v4-btn-primary">
                Book a CRM review
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </main>
  );
}
