// Prices come from the plan registry. Cloud services distinguish inventory versus live runtime in the portal.
import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ArrowRight, Headphones, IndianRupee, Lock, MapPin } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CATALOG_TAX_STAT_LABEL } from '@/lib/billing/catalogTaxPresentation';
import { DEPLOY_REGIONS } from '@/lib/international/deploy-regions';
import { planFeatureLabels, planSummary } from '@/lib/platform/plan-copy';
import { getActivePlans, paiseToRupees, type PlanCategory } from '@/lib/platform/plan-registry';
import CompareClient, { type ComparePlanRow } from './compare-client';

const FAMILIES: Array<{ category: PlanCategory; label: string; href: string }> = [
  { category: 'shared_hosting', label: 'Web hosting', href: '/vaulthost/shared/' },
  { category: 'vps', label: 'VPS', href: '/vaulthost/vps/' },
  { category: 'wordpress', label: 'WordPress', href: '/vaulthost/wordpress/' },
  { category: 'dedicated', label: 'Dedicated', href: '/vaulthost/dedicated/' },
  { category: 'email_hosting', label: 'Email', href: '/vaulthost/email/' },
];

const CLOUD: Array<{ category: PlanCategory; label: string; href: string }> = [
  { category: 'object_storage', label: 'Object storage', href: '/vaulthost/storage/' },
  { category: 'managed_db', label: 'Managed databases', href: '/vaulthost/managed-databases/' },
  { category: 'dns', label: 'DNS hosting', href: '/vaulthost/dns/' },
  { category: 'edge_compute', label: 'Workers', href: '/vaulthost/workers/' },
  { category: 'pages', label: 'Pages', href: '/vaulthost/pages/' },
  { category: 'kv_store', label: 'KV store', href: '/vaulthost/kv/' },
  { category: 'queues', label: 'Queues', href: '/vaulthost/queues/' },
  { category: 'tunnels', label: 'Tunnels', href: '/vaulthost/tunnel/' },
  { category: 'containers', label: 'Containers', href: '/vaulthost/containers/' },
  { category: 'cdn', label: 'CDN', href: '/vaulthost/cdn/' },
  { category: 'waf', label: 'WAF', href: '/vaulthost/waf/' },
  { category: 'ai_services', label: 'AI Gateway', href: '/vaulthost/ai-gateway/' },
];

const GA_REGIONS = DEPLOY_REGIONS.filter((region) => region.status === 'ga');
const UPTIME_CLAIM = getClaim('uptime_sla');

function hostingRows(): ComparePlanRow[] {
  return FAMILIES.flatMap((family) =>
    getActivePlans(family.category)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((plan) => ({
        id: plan.id,
        name: plan.name,
        family: family.label,
        short_description: planSummary(plan),
        price_monthly_paise: plan.price_monthly_paise,
        price_annual_paise: plan.price_annual_paise,
        features: planFeatureLabels(plan.features.filter((feature) => !/ddos/i.test(feature))),
        is_popular: Boolean(plan.is_popular),
      })),
  );
}

export default function ComparePage() {
  const reasons = [
    { icon: Lock, title: 'Data sovereignty', body: 'India-first hosting and account control.' },
    { icon: IndianRupee, title: 'INR plus GST', body: 'Clear INR pricing for Indian buyers.' },
    { icon: Headphones, title: 'Local engineering support', body: `${CONTACT.email.support} · ${CONTACT.phone.primary}` },
    { icon: MapPin, title: 'Locations', body: GA_REGIONS.map((region) => region.label.split(',')[0]).join(', ') },
  ];

  return (
    <div className="v4-page bg-ink min-h-screen pb-16">
      <PageHeroV4
        eyebrow="Compare plans"
        eyebrowIcon="server"
        title={<>Find the right <span className="text-signal">hosting plan.</span></>}
        description={`Compare VaultHost plans side by side. Prices in INR. ${CATALOG_TAX_STAT_LABEL}.`}
      />

      <CompareClient plans={hostingRows()} />
      <nav aria-label="Hosting products" className="mx-auto flex max-w-7xl flex-wrap justify-center gap-4 px-4 pt-8 text-sm">
        {FAMILIES.map((family) => <Link key={family.href} href={family.href} className="text-signal">{family.label} details</Link>)}
      </nav>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {reasons.map(({ icon: Icon, title, body }) => (
            <PanelCard key={title} className="v4-panel p-5">
              <Icon className="mb-3 h-6 w-6 text-signal" />
              <h2 className="font-medium text-text-primary-v4">{title}</h2>
              <p className="mt-1 text-sm text-text-secondary-v4">{body}</p>
            </PanelCard>
          ))}
        </div>
        {UPTIME_CLAIM ? (
          <p className="mt-4 text-center text-xs text-text-muted-v4">{UPTIME_CLAIM.label}: {renderClaimValue('uptime_sla')} ({UPTIME_CLAIM.status})</p>
        ) : null}
      </section>

      <section className="border-y border-hairline bg-ink-surface py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="mb-6 text-2xl font-semibold text-text-primary-v4">Cloud services</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CLOUD.map((item) => {
              const starter = getActivePlans(item.category)
                .filter((plan) => plan.price_monthly_paise > 0)
                .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise)[0];
              if (!starter) return null;
              return (
                <Link key={item.category} href={item.href} className="rounded-2xl border border-hairline bg-ink p-5 hover:border-signal/40">
                  <h3 className="font-medium text-text-primary-v4">{item.label}</h3>
                  <p className="mt-1 text-sm text-text-secondary-v4">{planSummary(starter)}</p>
                  <p className="mt-3 text-sm text-signal">From {paiseToRupees(starter.price_monthly_paise)}/mo</p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-12 text-center">
        <h2 className="text-2xl font-semibold text-text-primary-v4">Still deciding?</h2>
        <p className="mt-2 text-sm text-text-secondary-v4">Our team can help you choose. Orders are non-refundable once placed.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/vaulthost/pricing/" className="v4-btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm">View pricing <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/vaulthost/migration/" className="v4-btn-secondary px-6 py-3 text-sm">Assisted migration</Link>
          <Link href="/contact/" className="v4-btn-secondary px-6 py-3 text-sm">Talk to sales</Link>
        </div>
      </section>
    </div>
  );
}
