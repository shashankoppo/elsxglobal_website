import { Metadata } from 'next';
import Link from 'next/link';
import { createMetadata, createSchemaMarkup } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard, PanelCardBody } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { getActivePlans, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_NOTE } from '@/lib/billing/catalogTaxPresentation';
import {
  ADAPTER_ABSENT,
  DEFAULT_CACHE_TTL,
  MAX_CACHE_TTL,
  MAX_ORIGIN_URL,
  MAX_POLICY_NAME,
  MAX_POLICY_ROWS,
  MIN_CACHE_TTL,
  MIN_POLICY_NAME,
} from '@/lib/cdn/inventory';
import { ArrowRight, Clock, Globe, Shield } from 'lucide-react';

const CDN_PLANS = getActivePlans('cdn');

const FAQS = [
  {
    question: 'Does buying VaultCDN put my site on a global edge fleet?',
    answer:
      'No. Starter and Pro are beta control-plane SKUs. The desk stores origin, domain, and cache TTL for the signed-in account. A live CDN adapter, cache hit rates, and a PoP map are not published.',
  },
  {
    question: 'What can I store on a policy?',
    answer: `A policy name (${MIN_POLICY_NAME}–${MAX_POLICY_NAME} characters), an optional hostname, an optional origin URL up to ${MAX_ORIGIN_URL} characters, and a cache TTL between ${MIN_CACHE_TTL} and ${MAX_CACHE_TTL} seconds. The default TTL is ${DEFAULT_CACHE_TTL} seconds.`,
  },
  {
    question: 'Is WAF or DDoS included with this add-on?',
    answer:
      'No. WAF is a separate beta policy SKU on /vaulthost/waf. ddos-protect-starter is a paid incident SKU, not a scrubbing network. Saving CDN policy does not mitigate attacks.',
  },
  {
    question: 'How do I know when a live edge push exists?',
    answer: `${ADAPTER_ABSENT.title}. ${ADAPTER_ABSENT.detail}`,
  },
];

export const metadata: Metadata = createMetadata({
  title: 'CDN add-on — cache policy inventory, beta control plane | VaultHost',
  description:
    'VaultCDN Starter and Pro store cache policy for the signed-in account. A live global CDN, a PoP count, and cache hit rates are not published. INR from the plan registry.',
  keywords: ['VaultCDN', 'CDN policy India', 'cache TTL console', 'VaultHost CDN add-on'],
  canonical: `${CONTACT.website.main}/vaulthost/addons/cdn/`,
  breadcrumb: [
    { name: 'Home', url: `${CONTACT.website.main}/` },
    { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
    { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
    { name: 'CDN', url: `${CONTACT.website.main}/vaulthost/addons/cdn/` },
  ],
  faq: FAQS,
  serviceSchema: {
    name: 'VaultCDN policy add-on',
    description:
      'CDN policy inventory for VaultHost accounts. Not a live anycast CDN and not a published PoP fleet.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'CDN',
  },
});

export default function Page() {
  const schemas = createSchemaMarkup({
    canonical: `${CONTACT.website.main}/vaulthost/addons/cdn/`,
    breadcrumb: [
      { name: 'Home', url: `${CONTACT.website.main}/` },
      { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
      { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
      { name: 'CDN', url: `${CONTACT.website.main}/vaulthost/addons/cdn/` },
    ],
    faq: FAQS,
    serviceSchema: {
      name: 'VaultCDN policy add-on',
      description:
        'CDN policy inventory for VaultHost accounts. Not a live anycast CDN and not a published PoP fleet.',
      provider: 'VaultHost by ELSxGlobal',
      areaServed: 'India',
      category: 'CDN',
    },
  });

  return (
    <>
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
      ))}

      <PageHeroV4
        eyebrow="Add-ons · CDN"
        title={
          <>
            Cache policy for your account.{' '}
            <span className="text-signal">Adapter later.</span>
          </>
        }
        description="VaultCDN Starter and Pro check out as beta control-plane plans. The portal desk stores policy inventory. Coverage, a live CDN push, cache hit rates, and a city map are not published on this page."
      />

      <section className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Beta</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Control-plane SKUs</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">
                {MIN_CACHE_TTL}–{MAX_CACHE_TTL}s
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Cache TTL range</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">{MAX_POLICY_ROWS}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Policy rows listed</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Later</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Edge adapter status</div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold text-text-primary-v4 mb-3">What the CDN desk actually stores</h2>
          <p className="text-text-secondary-v4 max-w-3xl mb-10 leading-relaxed">
            This add-on URL is the older sibling of /vaulthost/cdn. Both describe the same desk.
            Create, edit, and delete policy for the signed-in account. Hits stay unpublished. Saving a
            row is not a cache fill and not a hostname cutover.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            <PanelCard>
              <PanelCardBody>
                <Globe className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Policy fields</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  Name, optional domain, optional origin URL, and cache TTL. Origin length is capped
                  at {MAX_ORIGIN_URL} characters. Invalid hostnames are rejected.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <Clock className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">TTL, not hit rate</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  TTL is stored intent: {MIN_CACHE_TTL} to {MAX_CACHE_TTL} seconds, default{' '}
                  {DEFAULT_CACHE_TTL}. The desk returns cacheHitRate as empty until a live adapter
                  exists.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <Shield className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Adapter status</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{ADAPTER_ABSENT.detail}</p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Starter vs Pro</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  Starter lists one origin or domain. Pro lists five origins and custom cache keys as
                  a manual staff path. Neither SKU claims a live fleet.
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Setup</h3>
                <ol className="text-sm text-text-secondary-v4 space-y-2 list-decimal list-inside">
                  <li>Checkout CDN Starter or Pro and acknowledge beta scope.</li>
                  <li>Open the portal CDN desk and store origin, domain, and TTL.</li>
                  <li>Read adapter status on the desk before you plan a launch around a city.</li>
                </ol>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-base font-semibold text-text-primary-v4 mb-2">Limits</h3>
                <ul className="text-sm text-text-secondary-v4 space-y-2">
                  <li>No published PoP count, image optimizer, or smart-routing product.</li>
                  <li>No WAF or DDoS bundle on this SKU.</li>
                  <li>No third-party CDN account is named or required on this page.</li>
                </ul>
              </PanelCardBody>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="relative py-16 bg-ink-surface border-y border-hairline">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold text-text-primary-v4 mb-3">Registry prices</h2>
          <p className="text-text-secondary-v4 mb-8">
            Beta control-plane prices from the plan registry. {CATALOG_TAX_NOTE}
          </p>
          <div className="grid sm:grid-cols-2 gap-5">
            {CDN_PLANS.map((plan) => (
              <PanelCard key={plan.id}>
                <PanelCardBody>
                  <h3 className="text-base font-semibold text-text-primary-v4 mb-1">{plan.name}</h3>
                  <p className="text-2xl font-semibold text-signal mb-2">
                    {paiseToRupees(plan.price_monthly_paise)}
                    <span className="text-sm text-text-muted-v4">/mo</span>
                  </p>
                  <p className="text-xs text-text-muted-v4 mb-3">
                    {paiseToRupees(plan.price_annual_paise)}/mo billed annually. {CATALOG_TAX_CARD_NOTE}
                  </p>
                  <p className="text-sm text-text-secondary-v4 mb-4">{plan.short_description}</p>
                  <ul className="text-xs text-text-secondary-v4 space-y-1 mb-4">
                    {plan.features.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}`}
                    className="inline-flex items-center gap-2 text-sm text-signal"
                  >
                    Checkout {plan.name} <ArrowRight className="h-4 w-4" />
                  </Link>
                </PanelCardBody>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="relative py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold text-text-primary-v4 mb-6">Questions</h2>
          <div className="space-y-5">
            {FAQS.map((faq) => (
              <div key={faq.question}>
                <h3 className="text-sm font-semibold text-text-primary-v4 mb-1">{faq.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-sm text-text-muted-v4">Questions: {CONTACT.email.support}</p>
          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <Link href="/portal/cloud/cdn/" className="inline-flex items-center gap-2 text-sm text-signal">
              Open the CDN desk <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/cdn/" className="text-sm text-text-muted-v4">
              Full CDN landing
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
