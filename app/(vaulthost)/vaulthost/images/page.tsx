import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  HardDrive,
  Headphones,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { MAX_OBJECT_BYTES, formatBytes } from '@/lib/storage/objectKeys';

const STORAGE_STARTER = getPlan('storage-starter');
const STORAGE_PRO = getPlan('storage-pro');
const STORAGE_BUSINESS = getPlan('storage-business');
const CDN_STARTER = getPlan('cdn-starter');
const CDN_PRO = getPlan('cdn-pro');
const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const MAX_LABEL = formatBytes(MAX_OBJECT_BYTES);
const STORAGE_PLANS = [STORAGE_STARTER, STORAGE_PRO, STORAGE_BUSINESS].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const CDN_PLANS = [CDN_STARTER, CDN_PRO].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const STORAGE_FACTS = [
  {
    title: 'Signed-in storage desk',
    detail:
      'GET and POST /api/cloud/storage require a signed-in session. After sign-in, /portal/cloud/storage lists this account’s buckets and objects. Anonymous visitors cannot upload, list, or download. Empty lists stay empty.',
  },
  {
    title: `Portal uploads stop at ${MAX_LABEL}`,
    detail: `The portal browser rejects an empty file and any object larger than ${MAX_LABEL}. A camera original or a large design export is often larger than that cap. This landing does not sell a larger image ingest path.`,
  },
  {
    title: 'Stored bytes keep the browser content type',
    detail:
      'Upload records the file’s reported content type, or application/octet-stream when the browser sends none. A PNG, JPEG, GIF, or already-encoded modern file is stored as bytes. The desk does not recode, resize, crop, or watermark that object.',
  },
  {
    title: 'Downloads stay authenticated attachments',
    detail:
      'A successful download returns the stored bytes with Content-Disposition as an attachment and Cache-Control private, no-store. Public-read can be recorded as requested on a bucket. Downloads still stay authenticated to the signed-in owner. That is file retrieval, not a public image URL and not a transform query string.',
  },
  {
    title: 'Platform file store by default',
    detail:
      'Unless the operator configured a non-loopback object-store adapter, bytes sit on this deployment’s platform file store. Adapter status is reported on the storage desk. That store is not an image origin and not a global delivery network.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No Images catalog SKU',
    detail:
      'The plan registry has no images category and no VaultImages plan id. Checkout rejects ids that are not in the registry. This landing does not invent a per-transform tariff, a free image tier, or a delivery pack.',
  },
  {
    title: 'No signed-in Images desk',
    detail:
      'The portal cloud hub lists storage, databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, onion mappings, and the AI Gateway. There is no Images desk, no media library, and no transform console on that hub.',
  },
  {
    title: 'Storage holds account files',
    detail: STORAGE_STARTER
      ? `${STORAGE_STARTER.name} (${STORAGE_STARTER.id}) sells account buckets on this deployment. Upload and download stay on the signed-in owner. A stored image file is not an optimized delivery asset.`
      : 'Paid storage SKUs sell account buckets. A stored image file is not an optimized delivery asset.',
  },
  {
    title: 'CDN stores cache policy',
    detail: CDN_STARTER
      ? `${CDN_STARTER.name} (${CDN_STARTER.id}) sells CDN policy inventory: origin, domain, and cache TTL on /portal/cloud/cdn. A live global CDN, an image optimizer, cache hit rates, and a PoP map are not published.`
      : 'CDN plans sell policy inventory. A live global delivery network and an image optimizer are not published.',
  },
  {
    title: 'Support tickets for media questions',
    detail:
      'Signed-in customers open /portal/support when they need a human on a paid service. A ticket does not create a transform worker, a public image hostname, or a resize API.',
  },
  {
    title: 'No live image optimization fleet',
    detail:
      'This platform does not run an on-the-fly resizer, a format converter, a smart-crop detector, a watermark worker, or a public images hostname. Custom media work is a quoted retainer, not a catalog Images product.',
  },
];

const FAQS = [
  {
    question: 'Is there an Images SKU I can buy?',
    answer:
      'No. The plan registry has no Images category and no VaultImages plan id. This landing does not sell transformations, a delivery tariff, or a free image tier. Checkout rejects ids that are not published.',
  },
  {
    question: 'Can I upload an image file today?',
    answer: STORAGE_STARTER
      ? `You can buy ${STORAGE_STARTER.id} or a larger storage SKU, sign in, create a bucket, and upload an object up to ${MAX_LABEL}. The stored object keeps the browser content type. The desk does not resize it, recode it, or publish a public image URL.`
      : `Portal upload is limited to ${MAX_LABEL} per object on the signed-in storage desk. The desk does not transform images.`,
  },
  {
    question: 'Where do stored image files live?',
    answer:
      'By default, bytes sit on this deployment’s platform file store and are served only to the signed-in owner. When the operator configures a non-loopback object-store adapter, portal upload writes there. Neither mode is a global image origin.',
  },
  {
    question: 'Does CDN policy optimize or deliver images?',
    answer: CDN_STARTER
      ? `${CDN_STARTER.name} (${CDN_STARTER.id}) and ${CDN_PRO ? `${CDN_PRO.name} (${CDN_PRO.id})` : 'the Pro CDN SKU'} store cache policy on the signed-in CDN desk. The desk reports when no live CDN adapter is attached. Stored TTL is not an image optimizer and not a PoP map. The CDN add-on landing already states there is no published image optimizer.`
      : 'CDN plans store cache policy. A live delivery network and an image optimizer are not published.',
  },
  {
    question: 'Is there a public transform hostname or query API?',
    answer:
      'No. There is no /portal/cloud/images desk, no /api/cloud/images route, no public images hostname, and no query parameters that resize or recode a stored object. The old sample URL that appended width, height, fit, format, and quality was not a shipped API.',
  },
  {
    question: 'Can staff prepare image variants for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not open an Images desk, a transform fleet, or a live delivery network.`
      : 'Staff hours are a quoted retainer. They do not open an Images desk.',
  },
  {
    question: 'How are storage and CDN plans billed?',
    answer: STORAGE_STARTER
      ? `${STORAGE_STARTER.name} (${STORAGE_STARTER.id}) is ${paiseToRupees(STORAGE_STARTER.price_monthly_paise)} per month. ${CDN_STARTER ? `${CDN_STARTER.name} (${CDN_STARTER.id}) is ${paiseToRupees(CDN_STARTER.price_monthly_paise)} per month.` : ''} ${CATALOG_TAX_NOTE} Those SKUs sell storage inventory or CDN policy. They are not an Images product.`
      : `Storage and CDN prices come from the plan registry. ${CATALOG_TAX_NOTE} They are not an Images SKU.`,
  },
  {
    question: 'Is there a published Images SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a transform start time, a cache-hit clock, or an image-delivery uptime figure. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not an Images guarantee.`
      : 'This landing does not publish a transform start time or an image-delivery uptime figure. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for image delivery that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function ImagesPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Images"
        eyebrowIcon="server"
        title={
          <>
            No image SKU.{' '}
            <span className="text-signal">Storage and CDN inventory are the shipped paths.</span>
          </>
        }
        description={`VaultHost does not sell an Images catalog product and does not run a live image optimizer or delivery fleet. Account files sit on the signed-in storage desk. Cache policy sits on the CDN desk. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/storage/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Storage landing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/cdn/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            CDN policy landing
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Images plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{MAX_LABEL}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Portal object upload cap</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No transform</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">No resize, recode, or crop desk</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_STAT_LABEL}, local support</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                What ships for Images today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in Images desk, no images SKU, and no published image hostname.
                This landing maps the paths that do exist: account storage, CDN policy inventory,
                portal support, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <ImageIcon className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <HardDrive className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Lock className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                  <p className="text-text-secondary-v4">{item.detail}</p>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Storage desk: files, not an image origin
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The customer desk is at /portal/cloud/storage. The API is /api/cloud/storage. Both stay
              scoped to the signed-in account. There is no /portal Images desk on the cloud hub.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {STORAGE_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no Images plan id. Do not check out an images SKU that is not published.</li>
                <li>If you need to store files, buy a storage plan in INR and open the storage desk after sign-in.</li>
                <li>Create a bucket. Upload objects up to {MAX_LABEL} from the console.</li>
                <li>Download stays an authenticated attachment for this account. It is not a public image URL.</li>
                <li>If you need cache policy records, buy a CDN plan and read adapter status on the CDN desk.</li>
                <li>If you need staff hours, ask sales about a support or DevOps retainer. A ticket does not invent a transform worker.</li>
              </ol>
              <Link href="/portal/cloud/storage/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open the storage desk <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">CDN inventory and staff</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                CDN plans store origin, domain, and TTL on /portal/cloud/cdn. The desk reports when
                no live CDN adapter is attached. Policy inventory is not an image optimizer, not a
                PoP map, and not an image-delivery SLA.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or an image datacenter.
              </p>
              <Link href="/vaulthost/cdn/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read CDN honesty <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Adjacent catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not an
              Images product. They sell account storage, CDN policy inventory, or staff hours.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-12">
            {STORAGE_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · adjacent storage
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                  <div>
                    <div className="text-3xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_monthly_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">{CATALOG_TAX_CARD_NOTE}</p>
                  </div>
                  <div>
                    <div className="text-xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_annual_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                  </div>
                </div>
                <ul className="mt-6 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  This SKU sells account storage. It does not open an Images desk or a transform fleet.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/storage/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Storage landing
                  </Link>
                </div>
              </PanelCard>
            ))}

            {CDN_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'beta'} · adjacent CDN policy
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                  <div>
                    <div className="text-3xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_monthly_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">{CATALOG_TAX_CARD_NOTE}</p>
                  </div>
                  <div>
                    <div className="text-xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_annual_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                  </div>
                </div>
                <ul className="mt-6 space-y-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                      <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  Catalog bullets are policy inventory. They are not a live image delivery network.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/cdn/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    CDN landing
                  </Link>
                </div>
              </PanelCard>
            ))}

            {RETAINERS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(plan.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                {plan.retainer_hours_monthly ? (
                  <p className="mt-4 text-sm text-text-secondary-v4">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <p className="text-xs text-text-muted-v4 mt-4">
                  Retainer hours are staff work. They do not open an Images desk, a transform fleet,
                  or a live delivery network.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/retainers/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Retainer catalog
                  </Link>
                </div>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as image infrastructure
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-12">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no Images SKU on this page. Do not check out an images id that is not in the registry.</li>
                  <li>If you need account files, buy a storage plan and open the storage desk after sign-in.</li>
                  <li>Keep the {MAX_LABEL} portal object cap in mind before you plan an image upload.</li>
                  <li>If you need cache policy records, buy a CDN plan and read adapter status on the CDN desk.</li>
                  <li>If you already have an account, open portal support for a human on a paid service.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/vaulthost/storage/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Storage landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/cloud/storage/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Storage desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/cdn/" className="inline-flex items-center gap-2 text-sm text-signal">
                    CDN landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/images-storage-and-cdn-inventory/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How Images maps to storage and CDN <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Contact sales <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>No Images SKU, per-transform tariff, or free image tier is published.</li>
                  <li>No signed-in Images desk, media library, or public image hostname.</li>
                  <li>No on-the-fly resize, format conversion, focal-point crop, variants, or watermark worker.</li>
                  <li>No transform query API and no global image CDN.</li>
                  <li>Portal uploads stop at {MAX_LABEL}. Downloads stay authenticated attachments.</li>
                  <li>CDN policy inventory is not a live global delivery network.</li>
                  <li>A support ticket is a staff thread. It is not an image pipeline.</li>
                  <li>Retainers are staff hours. They do not open an Images desk.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
