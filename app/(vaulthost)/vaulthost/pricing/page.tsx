// All prices come from the plan registry.
import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ArrowRight, Headphones, IndianRupee, KeyRound, MapPin, Shield } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { CATALOG_TAX_STAT_LABEL } from '@/lib/billing/catalogTaxPresentation';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { planFeatureLabels, planSummary } from '@/lib/platform/plan-copy';
import { getActivePlans, type BillingCycle } from '@/lib/platform/plan-registry';
import { PricingPageClient, type PricingFamily, type PricingPlanRow } from './pricing-client';

const GA_REGIONS = listGaDeployRegions();

const FAMILIES: PricingFamily[] = [
  { id: 'shared_hosting', label: 'Web hosting', href: '/vaulthost/shared/', note: 'Hosting for websites and growing businesses.', categories: ['shared_hosting'] },
  { id: 'vps', label: 'VPS', href: '/vaulthost/vps/', note: 'Virtual private servers with NVMe storage.', categories: ['vps'] },
  { id: 'wordpress', label: 'WordPress', href: '/vaulthost/wordpress/', note: 'Managed WordPress hosting with help from our team.', categories: ['wordpress'] },
  { id: 'dedicated', label: 'Dedicated', href: '/vaulthost/dedicated/', note: 'Bare-metal servers dedicated to your workloads.', categories: ['dedicated'] },
  { id: 'domains', label: 'Domains', href: '/vaulthost/domains/', note: 'Register a domain for 1 to 10 years. Search for your name to check availability.', categories: ['domains'] },
  { id: 'email_hosting', label: 'Email', href: '/vaulthost/email/', note: 'Business email on your own domain, priced per plan.', categories: ['email_hosting'] },
  {
    id: 'desks',
    label: 'Cloud services',
    href: '/vaulthost/cloud/',
    note: 'Databases, storage, DNS, containers, AI, and other cloud services managed from your portal.',
    categories: ['managed_db', 'containers', 'object_storage', 'edge_compute', 'pages', 'dns', 'kv_store', 'queues', 'analytics', 'tunnels', 'ai_services', 'cdn', 'waf', 'marketplace', 'privacy'],
  },
  { id: 'reseller', label: 'Reseller', href: '/vaulthost/reseller/', note: 'Reseller hosting and white-label panels for agencies.', categories: ['reseller'] },
  { id: 'backup', label: 'Backup', href: '/vaulthost/addons/backups/', note: 'Daily backups for your hosting services.', categories: ['backup'] },
  { id: 'website_builder', label: 'Website builder', href: '/vaulthost/website-builder/', note: 'A managed website builder for small businesses.', categories: ['website_builder'] },
  { id: 'retainer', label: 'Support plans', href: '/vaulthost/retainers/', note: 'Monthly engineering support and DevOps retainers.', categories: ['retainer'] },
];

const CHECKOUT_STEPS = [
  { label: '1. Choose a plan', detail: 'Select a product and a monthly or annual billing cycle.' },
  { label: '2. Configure your order', detail: 'Add your domain, location, and billing details. GSTIN is optional.' },
  { label: '3. Pay securely', detail: 'Indian buyers pay INR plus GST, and other buyers pay the tax for their country. Payments are processed by Razorpay.' },
  { label: '4. Get started', detail: 'Setup is staff-managed unless automated provisioning is assigned. Your access details appear in the portal.' },
];

function publicFeatures(features: string[]): string[] {
  return planFeatureLabels(features.filter((feature) => !/ddos/i.test(feature)));
}

function catalogPlans(): PricingPlanRow[] {
  const categories = new Set(FAMILIES.flatMap((family) => family.categories));
  return getActivePlans()
    .filter((plan) => categories.has(plan.category) && plan.price_monthly_paise > 0)
    .map((plan) => ({
      id: plan.id,
      name: plan.name,
      category: plan.category,
      maturity: plan.maturity ?? 'ga',
      short_description: planSummary(plan),
      features: publicFeatures(plan.features),
      price_monthly_paise: plan.price_monthly_paise,
      price_annual_paise: plan.price_annual_paise,
      is_popular: Boolean(plan.is_popular),
      available_billing_cycles: (plan.available_billing_cycles ?? ['monthly', 'annual']) as BillingCycle[],
    }));
}

export default function PricingPage({ searchParams }: { searchParams?: { category?: string } }) {
  const plans = catalogPlans();
  const reasons = [
    { icon: IndianRupee, title: 'INR plus GST', body: 'Transparent INR pricing. Add your GSTIN at checkout for business invoices.' },
    { icon: Shield, title: 'Data sovereignty', body: 'India-first hosting and account control.' },
    { icon: Headphones, title: 'Local engineering support', body: `Reach us at ${CONTACT.email.support} or ${CONTACT.phone.primary}.` },
    { icon: MapPin, title: 'Indian locations', body: GA_REGIONS.map((region) => region.label.split(',')[0]).join(', ') },
    { icon: KeyRound, title: 'Guided setup', body: 'Our team sets up your service and delivers your access details in the portal.' },
  ];

  return (
    <div className="v4-page bg-ink min-h-screen pb-16">
      <PageHeroV4
        eyebrow="Pricing"
        eyebrowIcon="server"
        title={
          <>
            Simple, transparent pricing.{' '}
            <span className="text-signal">Billed in INR.</span>
          </>
        }
        description={`Choose the hosting, domain, or cloud plan that fits your needs. ${CATALOG_TAX_STAT_LABEL}.`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <a href="#plans" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium">
            Browse plans <ArrowRight className="h-4 w-4" />
          </a>
          <Link href="/contact/?intent=quote&product=pricing" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium">
            Talk to sales
          </Link>
        </div>
      </PageHeroV4>

      <div id="plans" className="scroll-mt-20 py-12 sm:py-16 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <PricingPageClient plans={plans} families={FAMILIES} initialCategory={searchParams?.category} />
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl font-bold text-text-primary-v4 text-center mb-10">Why choose VaultHost</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {reasons.map(({ icon: Icon, title, body }) => (
              <PanelCard key={title} className="v4-panel h-full p-5">
                <Icon className="w-6 h-6 text-signal mb-3" />
                <h3 className="font-medium text-text-primary-v4 mb-2">{title}</h3>
                <p className="text-sm text-text-secondary-v4">{body}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl font-bold text-text-primary-v4 text-center mb-10">How ordering works</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {CHECKOUT_STEPS.map((item) => (
              <PanelCard key={item.label} className="v4-panel p-6">
                <h3 className="font-medium text-text-primary-v4 mb-2">{item.label}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <p className="mt-8 text-center text-sm text-text-muted-v4">
            Orders are non-refundable once placed. Contact {CONTACT.email.sales} if you need help choosing a plan.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/vaulthost/compare/" className="inline-flex items-center gap-2 text-sm text-signal">Compare plans <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/vaulthost/data-centers/" className="inline-flex items-center gap-2 text-sm text-signal">Locations <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">Contact sales <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
