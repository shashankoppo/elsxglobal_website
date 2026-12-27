'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, ArrowRight, Server } from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { SectionLabelV4 } from '@/components/ui/section-label-v4';
import {
  Accordion, AccordionItem, AccordionTrigger, AccordionContent,
} from '@/components/ui/accordion';
import {
  CATALOG_TAX_NOTE,
} from '@/lib/billing/catalogTaxPresentation';
import {
  getActivePlans,
  paiseToRupees,
} from '@/lib/platform/plan-registry';

const VPS_PLANS = getActivePlans('vps')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const SHARED_FROM = getActivePlans('shared_hosting')
  .slice()
  .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise)[0];
const WORDPRESS_FROM = getActivePlans('wordpress')
  .slice()
  .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise)[0];

const FAQS = [
  { q: 'Is there a free tier?', a: 'No. VaultHost is a premium platform. Edge, storage, tunnels, and AI gateway start at paid Starter tiers from the plan registry.' },
  { q: 'Can I switch plans later?', a: 'You can request an upgrade or downgrade. Changes follow staff review and the published plan catalog.' },
  { q: 'What does annual billing save?', a: 'Annual catalog prices are stored in the plan registry in paise. Checkout uses those amounts plus GST.' },
  { q: 'Are these prices the checkout prices?', a: 'Yes. This page reads vps-nano, vps-standard, vps-pro, and vps-elite from lib/platform/plan-registry.ts — the same source checkout uses.' },
  { q: 'Do you offer custom enterprise pricing?', a: 'Yes. Larger or dedicated footprints are quoted. Contact sales for a scoped quote.' },
  { q: 'What support is included?', a: 'Local engineering support through the portal and contact channels. A 24/7 dedicated phone clock is not published on these SKUs.' },
];

export default function PricingPage() {
  const [annual, setAnnual] = useState(false);

  return (
    <div className="v4-page">
      <PageHeroV4
        eyebrow="VaultHost Pricing"
        eyebrowIcon={Server}
        title={<>Catalog prices. Same source as checkout.</>}
        description={`Same plan-registry prices as /vaulthost/pricing and checkout. Shared from ${SHARED_FROM ? paiseToRupees(SHARED_FROM.price_monthly_paise) : 'registry'}/mo, WordPress ${WORDPRESS_FROM ? paiseToRupees(WORDPRESS_FROM.price_monthly_paise) : 'registry'}/mo, VPS from ${VPS_PLANS[0] ? paiseToRupees(VPS_PLANS[0].price_monthly_paise) : 'registry'}/mo. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center flex-wrap">
          <div className="inline-flex items-center gap-1 p-1 rounded-panel border border-hairline bg-ink-surface-2 max-w-full">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`px-4 py-2 rounded-chip text-sm font-medium transition-colors ${!annual ? 'bg-signal/15 text-signal' : 'text-text-muted-v4 hover:text-text-secondary-v4'}`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`px-4 py-2 rounded-chip text-sm font-medium transition-colors ${annual ? 'bg-signal/15 text-signal' : 'text-text-muted-v4 hover:text-text-secondary-v4'}`}
            >
              Annual
            </button>
          </div>
          <Link
            href="/vaulthost/pricing"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            View All Cloud &amp; Server Plans <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </PageHeroV4>

      <section className="v4-section-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {VPS_PLANS.map((plan) => {
              const paise = annual ? plan.price_annual_paise : plan.price_monthly_paise;
              const targetHref = `/vaulthost/checkout?plan=${plan.id}&billing=${annual ? 'annual' : 'monthly'}`;
              return (
                <div key={plan.id} className="flex">
                  <PanelCard hover className={`p-6 flex flex-col justify-between h-full w-full relative ${plan.is_popular ? 'border-signal/50' : ''}`}>
                    <div>
                      {plan.is_popular && (
                        <div className="absolute -top-3 inset-x-0 flex justify-center z-10">
                          <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-signal text-ink text-[10px] font-bold uppercase tracking-widest whitespace-nowrap">
                            Most Popular
                          </span>
                        </div>
                      )}
                      <h3 className="text-base font-semibold text-text-primary-v4">{plan.name}</h3>
                      <p className="mt-1 text-xs text-text-muted-v4">{plan.short_description}</p>
                      <div className="mt-3 flex items-baseline gap-1">
                        <span className="v4-readout-primary text-2xl">{paiseToRupees(paise)}</span>
                        <span className="v4-readout text-xs text-text-muted-v4">/mo</span>
                      </div>
                      <div className="mt-6 space-y-2.5">
                        {(plan.features || []).map((feature) => (
                          <div key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                            <Check className="h-4 w-4 text-good shrink-0 mt-0.5" />
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <Link
                      href={targetHref}
                      className={`mt-6 block text-center py-3 rounded-btn text-sm font-medium ${
                        plan.is_popular ? 'v4-btn-primary' : 'v4-btn-secondary'
                      }`}
                    >
                      Get Started
                    </Link>
                  </PanelCard>
                </div>
              );
            })}
            <div className="flex">
              <PanelCard hover className="p-6 flex flex-col justify-between h-full w-full">
                <div>
                  <h3 className="text-base font-semibold text-text-primary-v4">Custom</h3>
                  <p className="mt-1 text-xs text-text-muted-v4">Dedicated or larger footprints are quoted. They are not a published catalog SKU on this page.</p>
                  <p className="mt-3 v4-readout-primary text-2xl">Quote</p>
                </div>
                <Link href="/contact" className="mt-6 block text-center py-3 rounded-btn text-sm font-medium v4-btn-secondary">
                  Contact Sales
                </Link>
              </PanelCard>
            </div>
          </div>
        </div>
      </section>

      <section className="v4-section-sm bg-ink-surface">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <SectionLabelV4 icon={Server}>FAQ</SectionLabelV4>
            <h2 className="mt-4 text-3xl sm:text-4xl lg:text-5xl font-bold v4-display text-text-primary-v4">Frequently Asked Questions</h2>
          </div>
          <Accordion type="single" collapsible className="space-y-3">
            {FAQS.map((faq) => (
              <AccordionItem key={faq.q} value={faq.q} className="v4-panel rounded-panel px-5 border-b-0">
                <AccordionTrigger className="text-left text-sm font-medium text-text-primary-v4 hover:text-signal transition-colors py-4">
                  {faq.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm text-text-secondary-v4 leading-relaxed pb-4">
                  {faq.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section className="v4-section-sm">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 lg:px-16 text-center">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold v4-display text-text-primary-v4">Still Have Questions?</h2>
          <p className="mt-4 text-base sm:text-lg text-text-secondary-v4">Talk to our team about custom infrastructure needs.</p>
          <Link href="/contact" className="mt-8 inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-btn v4-btn-primary text-sm w-full sm:w-auto">
            Contact Sales <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
