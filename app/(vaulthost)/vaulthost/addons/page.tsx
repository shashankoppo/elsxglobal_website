import Link from 'next/link';
import { Metadata } from 'next';
import { createMetadata } from '@/lib/seo';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard, PanelCardBody } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { MAX_OBJECT_BYTES } from '@/lib/storage/objectKeys';
import {
  ADAPTER_ABSENT,
  DEFAULT_CACHE_TTL,
  MAX_CACHE_TTL,
  MAX_POLICY_ROWS,
  MIN_CACHE_TTL,
} from '@/lib/cdn/inventory';
import {
  ArrowRight,
  Database,
  Globe,
  HardDrive,
  Network,
  Server,
  Shield,
} from 'lucide-react';

export const metadata: Metadata = createMetadata({
  title: 'VaultHost add-ons — registry SKUs, storage desk, CDN policy | VaultHost',
  description:
    'What VaultHost actually sells beside hosting: storage, CDN, WAF, backup, and website-builder plans from the plan registry. Checkout extras are a separate catalog. There is no DDoS add-on SKU.',
  keywords: [
    'VaultHost add-ons',
    'object storage India',
    'CDN policy console',
    'daily backup retainer',
    'INR hosting add-ons',
    'static IPv4 add-on',
  ],
  canonical: `${CONTACT.website.main}/vaulthost/addons/`,
  breadcrumb: [
    { name: 'Home', url: `${CONTACT.website.main}/` },
    { name: 'VaultHost', url: `${CONTACT.website.main}/vaulthost/` },
    { name: 'Add-ons', url: `${CONTACT.website.main}/vaulthost/addons/` },
  ],
  serviceSchema: {
    name: 'VaultHost add-on catalog',
    description:
      'Registry-backed VaultHost products that sit beside hosting. DDoS, zero-egress storage, and a live anycast CDN are not sold here.',
    provider: 'VaultHost by ELSxGlobal',
    areaServed: 'India',
    category: 'Hosting Add-ons',
  },
});

const MAX_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));

const STORAGE_PLANS = getActivePlans('object_storage');
const CDN_PLANS = getActivePlans('cdn');
const BACKUP_PLAN = getPlan('backup-daily');
const BUILDER_PLAN = getPlan('website-builder-starter');
const WAF_PLAN = getPlan('waf-starter');

function PlanPrice({ planId }: { planId: string }) {
  const plan = getPlan(planId);
  if (!plan) return null;
  return (
    <p className="text-sm text-text-secondary-v4">
      {paiseToRupees(plan.price_monthly_paise)}/mo, or {paiseToRupees(plan.price_annual_paise)}/mo billed annually. {CATALOG_TAX_CARD_NOTE}.
    </p>
  );
}

export default function AddonsPage() {
  return (
    <>
      <PageHeroV4
        eyebrow="VaultHost add-ons"
        eyebrowIcon="server"
        title={
          <>
            Products beside hosting.{' '}
            <span className="text-signal">Registry first.</span>
          </>
        }
        description="This catalog lists VaultHost SKUs that checkout from the plan registry, then the desks those SKUs unlock. Optional checkout extras live in a separate hosting_addons table and only appear at checkout when staff activate a row. There is no catalog DDoS add-on, no zero-egress storage tariff, and no live anycast CDN on this plane."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/pricing/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Browse registry pricing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/storage/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Object storage desk
          </Link>
        </div>
      </PageHeroV4>

      <section className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Registry</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Prices in paise, shown as INR</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">{MAX_MB} MB</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Max storage object</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">Policy</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">CDN and WAF desks</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-medium text-text-primary-v4 mb-1">No DDoS SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Incidents go to support</div>
            </div>
          </div>
        </div>
      </section>

      <section className="relative py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-3">
              Two catalogs, not one marketplace
            </h2>
            <p className="text-text-secondary-v4 leading-relaxed">
              VaultHost checkout sells plans from the plan registry. Those SKUs have ids, paise prices, and
              signed-in desks. Hosting checkout can also list optional extras from the hosting_addons table
              when a row is active. This page does not invent names or rupee amounts for extras that are not
              in the registry. If the extras table is empty, checkout simply shows no extra line items.
            </p>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">Plan-registry products</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  Storage, CDN, WAF, the daily backup retainer, and website builder are first-class SKUs.
                  You buy them with <code className="text-xs">?plan=</code> on checkout. Fulfillment follows
                  the same paid-order path as hosting. {CATALOG_TAX_NOTE}
                </p>
              </PanelCardBody>
            </PanelCard>
            <PanelCard>
              <PanelCardBody>
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">Checkout extras</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">
                  Optional extras attach to a hosting order. Staff maintain the rows in admin. A purchased
                  extra is a billed note on the order. Automated provisioning only special-cases a static
                  IPv4 id. This landing does not treat extras as a live DDoS, SSL, or CDN marketplace.
                </p>
              </PanelCardBody>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="relative py-16 bg-ink-surface border-y border-hairline">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-3">
            What ships on the add-ons plane
          </h2>
          <p className="text-text-secondary-v4 max-w-3xl mb-10 leading-relaxed">
            Each card below is a real App Router page plus a registry SKU or an honest “no SKU” statement.
            Lead with data residency on this deployment, INR plus GST, and local engineering support.
          </p>

          <div className="grid md:grid-cols-2 gap-5">
            <PanelCard className="flex flex-col">
              <PanelCardBody className="flex flex-col h-full">
                <Database className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">Object storage</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4 flex-1">
                  Paid Storage Starter, Pro, and Business plans open the account file store on this
                  deployment. Portal upload and download stay on the signed-in owner. Objects are capped at{' '}
                  {MAX_MB} MB. Region names are inventory labels. An object-store adapter is used only when
                  the operator configured a non-loopback endpoint.
                </p>
                <ul className="text-sm text-text-secondary-v4 space-y-1 mb-4">
                  {STORAGE_PLANS.map((plan) => (
                    <li key={plan.id}>
                      {plan.name}: {paiseToRupees(plan.price_monthly_paise)}/mo
                    </li>
                  ))}
                </ul>
                <div className="flex flex-col gap-2 text-sm">
                  <Link href="/vaulthost/addons/object-storage/" className="inline-flex items-center gap-2 text-signal">
                    Storage add-on page <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/storage/" className="text-text-muted-v4">
                    Product landing /vaulthost/storage
                  </Link>
                </div>
              </PanelCardBody>
            </PanelCard>

            <PanelCard className="flex flex-col">
              <PanelCardBody className="flex flex-col h-full">
                <Globe className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">CDN policy</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4 flex-1">
                  VaultCDN Starter and Pro are beta control-plane SKUs. The signed-in desk stores policy
                  name, domain, origin, and cache TTL ({MIN_CACHE_TTL}–{MAX_CACHE_TTL} seconds, default{' '}
                  {DEFAULT_CACHE_TTL}). Up to {MAX_POLICY_ROWS} policy rows. {ADAPTER_ABSENT.detail}
                </p>
                <ul className="text-sm text-text-secondary-v4 space-y-1 mb-4">
                  {CDN_PLANS.map((plan) => (
                    <li key={plan.id}>
                      {plan.name}: {paiseToRupees(plan.price_monthly_paise)}/mo
                    </li>
                  ))}
                </ul>
                <div className="flex flex-col gap-2 text-sm">
                  <Link href="/vaulthost/addons/cdn/" className="inline-flex items-center gap-2 text-signal">
                    CDN add-on page <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/cdn/" className="text-text-muted-v4">
                    Product landing /vaulthost/cdn
                  </Link>
                </div>
              </PanelCardBody>
            </PanelCard>

            <PanelCard className="flex flex-col">
              <PanelCardBody className="flex flex-col h-full">
                <HardDrive className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">Daily backup retainer</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4 flex-1">
                  {BACKUP_PLAN?.short_description} Scope is confirmed with support. This is not a named
                  third-party backup appliance and not a 90-day one-click restore claim.
                </p>
                {BACKUP_PLAN ? <PlanPrice planId={BACKUP_PLAN.id} /> : null}
                <div className="flex flex-col gap-2 text-sm mt-4">
                  <Link href="/vaulthost/addons/backups/" className="inline-flex items-center gap-2 text-signal">
                    Backup add-on page <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/backup/" className="text-text-muted-v4">
                    Product landing /vaulthost/backup
                  </Link>
                </div>
              </PanelCardBody>
            </PanelCard>

            <PanelCard className="flex flex-col">
              <PanelCardBody className="flex flex-col h-full">
                <Server className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">Website builder</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4 flex-1">
                  {BUILDER_PLAN?.short_description} Registry features: {(BUILDER_PLAN?.features || []).join(', ')}.
                  There is no separate add-on price list on this child URL.
                </p>
                {BUILDER_PLAN ? <PlanPrice planId={BUILDER_PLAN.id} /> : null}
                <div className="flex flex-col gap-2 text-sm mt-4">
                  <Link href="/vaulthost/addons/website-builder/" className="inline-flex items-center gap-2 text-signal">
                    Builder add-on page <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/website-builder/" className="text-text-muted-v4">
                    Product landing /vaulthost/website-builder
                  </Link>
                </div>
              </PanelCardBody>
            </PanelCard>

            <PanelCard className="flex flex-col">
              <PanelCardBody className="flex flex-col h-full">
                <Network className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">Static IPv4</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4 flex-1">
                  VPS plan features say static IPv4 is an add-on. There is no dedicated-ip SKU in the plan
                  registry. The portal shows an address only after fulfillment records one. This add-on URL
                  does not publish a rupee price, a free IPv6 block, or a city picker.
                </p>
                <Link href="/vaulthost/addons/dedicated-ip/" className="inline-flex items-center gap-2 text-signal text-sm">
                  Static IPv4 page <ArrowRight className="h-4 w-4" />
                </Link>
              </PanelCardBody>
            </PanelCard>

            <PanelCard className="flex flex-col">
              <PanelCardBody className="flex flex-col h-full">
                <Shield className="h-8 w-8 text-signal mb-4" />
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">WAF policy, not a DDoS add-on</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4 flex-1">
                  VaultWAF Starter is a beta policy SKU on its own landing. Saving detect or block intent
                  does not attach a live WAF fleet. VaultHost does not sell a DDoS add-on in the plan
                  registry. Availability incidents go to Portal Support with the service id.
                </p>
                {WAF_PLAN ? <PlanPrice planId={WAF_PLAN.id} /> : null}
                <div className="flex flex-col gap-2 text-sm mt-4">
                  <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-signal">
                    VaultWAF landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ddos/" className="text-text-muted-v4">
                    Incident posture /vaulthost/ddos
                  </Link>
                </div>
              </PanelCardBody>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="relative py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-semibold tracking-tight mb-4 text-text-primary-v4">
            How to buy, and what happens next
          </h2>
          <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside mb-8">
            <li>Pick a registry SKU from pricing or from the child pages on this plane.</li>
            <li>Checkout in INR. {CATALOG_TAX_CARD_NOTE}. Beta CDN and WAF plans ask you to acknowledge scope.</li>
            <li>After payment, open the signed-in desk for that product. Empty inventory stays empty.</li>
            <li>If you need static IPv4 or a scoped extra, say so at checkout or write sales. Do not assume a published extra price from this page.</li>
          </ol>
          <p className="text-sm text-text-muted-v4 mb-8">
            Questions: {CONTACT.email.support} · {CONTACT.phone.primary}
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href="/vaulthost/checkout/?plan=storage-starter"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
            >
              Start with Storage Starter <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/contact/"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
            >
              Talk to sales
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
