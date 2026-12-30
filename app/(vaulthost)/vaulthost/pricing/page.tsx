// All prices come from the plan registry.
import Link from 'next/link';
import { VhButton, VhCta, VhFaq, VhFeature, VhHeading, VhHero, VhSection, VhSteps } from '@/components/vaulthost/kit';
import { Headphones, IndianRupee, KeyRound, MapPin, Shield } from 'lucide-react';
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
  { id: 'reseller', label: 'Reseller', href: '/vaulthost/reseller/', note: 'Reseller hosting with a staff-issued white-label brand kit.', categories: ['reseller'] },
  { id: 'backup', label: 'Backup', href: '/vaulthost/addons/backups/', note: 'Backup add-ons fulfilled by staff after purchase.', categories: ['backup'] },
  { id: 'website_builder', label: 'Website builder', href: '/vaulthost/website-builder/', note: 'A managed website builder, provisioned by staff until the builder plane is live.', categories: ['website_builder'] },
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
    <div className="v4-page bg-ink min-h-screen">
      <VhHero
        eyebrow="Pricing"
        icon={IndianRupee}
        title={<>Simple, transparent pricing. <span className="text-signal">Billed in INR.</span></>}
        description={`Choose the hosting, domain, or cloud plan that fits your needs. ${CATALOG_TAX_STAT_LABEL}.`}
        actions={<><VhButton href="#plans">Browse plans</VhButton><VhButton href="#custom-compute" secondary>Build a custom server</VhButton><VhButton href="/contact/?intent=quote&product=pricing" secondary>Talk to sales</VhButton></>}
      >
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Link href="/vaulthost/compare/" className="vh-chip">Compare plans</Link>
          <Link href="/vaulthost/domains/pricing/" className="vh-chip">Domain pricing</Link>
          <Link href="/vaulthost/plans/" className="vh-chip">All plans</Link>
        </div>
      </VhHero>

      <section id="plans" className="scroll-mt-20 border-b border-hairline py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <PricingPageClient plans={plans} families={FAMILIES} initialCategory={searchParams?.category} />
        </div>
      </section>

      <VhSection>
        <VhHeading center eyebrow="Included" title="Why choose VaultHost" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {reasons.map(({ icon, title, body }) => <VhFeature key={title} icon={icon} title={title} body={body} />)}
        </div>
      </VhSection>

      <VhSection band>
        <VhHeading center eyebrow="Ordering" title="How ordering works" />
        <VhSteps steps={CHECKOUT_STEPS.map((step) => ({ title: step.label, body: step.detail }))} />
      </VhSection>

      <VhFaq
        faqs={[
          { question: 'How does annual billing work?', answer: 'Annual plans show the monthly equivalent. The full 12-month amount is shown on each plan card before you check out.' },
          { question: 'Is tax included in these prices?', answer: 'Tax is added at checkout based on your billing country. Indian buyers pay INR plus GST and can add a GSTIN.' },
          { question: 'Can I get a custom server?', answer: 'Yes. Use the custom compute builder on this page, or contact sales for a custom configuration.' },
          { question: 'Can I cancel for a refund?', answer: `Orders are non-refundable once placed. Contact ${CONTACT.email.sales} if you need help choosing a plan.` },
        ]}
      />

      <VhCta
        title="Need help choosing?"
        body="Our team can recommend the right plan for your workload."
        primary={{ href: '/contact/', label: 'Contact sales' }}
        secondary={{ href: '/vaulthost/data-centers/', label: 'See locations' }}
      />
    </div>
  );
}

