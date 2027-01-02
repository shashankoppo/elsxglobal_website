// Prices come from the plan registry. Cloud services distinguish inventory versus live runtime in the portal.
import Link from 'next/link';
import { ProductExplorer } from '@/components/vaulthost/interactive-kit';
import { VhCta, VhFeature, VhHeading, VhHero, VhSection } from '@/components/vaulthost/kit';
import { GitCompare, Headphones, IndianRupee, Lock, MapPin } from 'lucide-react';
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
  { category: 'reseller', label: 'Reseller', href: '/vaulthost/reseller/' },
  { category: 'website_builder', label: 'Website builder', href: '/vaulthost/website-builder/' },
  { category: 'backup', label: 'Backup', href: '/vaulthost/backup/' },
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
  { category: 'ssl', label: 'SSL', href: '/vaulthost/ssl/' },
  { category: 'ddos', label: 'DDoS incident', href: '/vaulthost/ddos/' },
  { category: 'static_ip', label: 'Static IPv4', href: '/vaulthost/addons/dedicated-ip/' },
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
    <div className="v4-page bg-ink min-h-screen">
      <VhHero
        eyebrow="Compare plans"
        icon={GitCompare}
        title={<>Find the right <span className="text-signal">hosting plan.</span></>}
        description={`Compare VaultHost plans side by side. Prices in INR. ${CATALOG_TAX_STAT_LABEL}.`}
      >
        <nav aria-label="Hosting products" className="mt-8 flex flex-wrap justify-center gap-2">
          {FAMILIES.map((family) => <Link key={family.href} href={family.href} className="vh-chip">{family.label} details</Link>)}
        </nav>
      </VhHero>

      <CompareClient plans={hostingRows()} />

      <VhSection>
        <VhHeading center eyebrow="Every plan" title="What comes with VaultHost" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {reasons.map(({ icon, title, body }) => <VhFeature key={title} icon={icon} title={title} body={body} />)}
        </div>
        {UPTIME_CLAIM ? (
          <p className="mt-6 text-center text-xs text-text-muted-v4">{UPTIME_CLAIM.label}: {renderClaimValue('uptime_sla')} ({UPTIME_CLAIM.status})</p>
        ) : null}
      </VhSection>

      <VhSection band>
        <VhHeading eyebrow="Cloud" title="Cloud services" action={{ href: '/vaulthost/cloud/', label: 'Explore cloud' }} />
        <ProductExplorer
          items={CLOUD.flatMap((item) => {
            const starter = getActivePlans(item.category)
              .filter((plan) => plan.price_monthly_paise > 0)
              .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise)[0];
            return starter ? [{ group: starter.maturity === 'beta' ? 'Beta' : 'Available', name: item.label, body: planSummary(starter), href: item.href, price: `From ${paiseToRupees(starter.price_monthly_paise)}/mo` }] : [];
          })}
        />
      </VhSection>

      <div className="pt-16">
        <VhCta
          title="Still deciding?"
          body="Our team can help you choose. Orders are non-refundable once placed."
          primary={{ href: '/vaulthost/pricing/', label: 'View pricing' }}
          secondary={{ href: '/contact/', label: 'Talk to sales' }}
        >
          <Link href="/vaulthost/migration/" className="mt-6 inline-block text-sm font-medium underline">Assisted migration</Link>
        </VhCta>
      </div>
    </div>
  );
}

