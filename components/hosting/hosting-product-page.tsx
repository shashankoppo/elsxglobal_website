import Link from 'next/link';
import { ArrowRight, Check, Cpu, Gauge, Globe, Headphones, LayoutDashboard, Mail, MapPin, Receipt, Server, ShieldCheck, Terminal, type LucideIcon } from 'lucide-react';
import { HomePlanPicker } from '@/components/hosting/home-plan-picker';
import { FeatureTabs, PlanConfigurator } from '@/components/vaulthost/interactive-kit';
import { VhButton, VhCta, VhFaq, VhFeature, VhHeading, VhHero, VhSection, VhSteps, VhSubnav } from '@/components/vaulthost/kit';
import { CONTACT } from '@/lib/contact';
import { formatPaise } from '@/lib/i18n/format';
import { planFeatureLabels, planSummary } from '@/lib/platform/plan-copy';
import type { PlanDefinition } from '@/lib/platform/plan-registry';

type Item = { title: string; body: string };
type LinkItem = { href: string; label: string };

export type HostingProductPageProps = {
  eyebrow: string;
  title: string;
  highlight: string;
  description: string;
  plans: PlanDefinition[];
  regions: Array<{ id: string; label: string }>;
  taxNote: string;
  quoteHref: string;
  benefits: Item[];
  steps: Item[];
  faqs: Array<{ question: string; answer: string }>;
  links: LinkItem[];
  notes: string[];
  options?: { title: string; items: string[] };
};

const PRODUCT: Record<string, { path: string; icon: LucideIcon; uses: Item[] }> = {
  vps: {
    path: '/vaulthost/vps/',
    icon: Server,
    uses: [
      { title: 'Web applications', body: 'Run production apps and APIs on resources sized for your traffic.' },
      { title: 'Databases', body: 'Host your own database on NVMe storage.' },
      { title: 'Staging and development', body: 'Keep a separate environment for testing releases.' },
    ],
  },
  dedicated: {
    path: '/vaulthost/dedicated/',
    icon: Cpu,
    uses: [
      { title: 'High-traffic platforms', body: 'Give busy workloads an entire physical machine.' },
      { title: 'Data-heavy workloads', body: 'Keep large datasets and processing on single-tenant hardware.' },
      { title: 'Isolated environments', body: 'Separate sensitive systems from shared infrastructure.' },
    ],
  },
  wordpress: {
    path: '/vaulthost/wordpress/',
    icon: Globe,
    uses: [
      { title: 'Business websites', body: 'Launch a company site with setup handled by our team.' },
      { title: 'Blogs and publishing', body: 'Focus on content while our team looks after updates.' },
      { title: 'Online stores', body: 'Build a WordPress storefront on managed hosting.' },
    ],
  },
  shared_hosting: {
    path: '/vaulthost/shared/',
    icon: Globe,
    uses: [
      { title: 'Small businesses', body: 'Get your company website online with guided setup.' },
      { title: 'Portfolios', body: 'Showcase your work on your own domain.' },
      { title: 'Landing pages', body: 'Publish campaign and event pages quickly.' },
    ],
  },
  email_hosting: {
    path: '/vaulthost/email/',
    icon: Mail,
    uses: [
      { title: 'Company mailboxes', body: 'Send and receive mail from your own domain.' },
      { title: 'Team inboxes', body: 'Give each teammate a professional address.' },
      { title: 'Customer communication', body: 'Keep sales and support conversations on your brand.' },
    ],
  },
};

const SPEC_ROWS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'CPU', pattern: /vCPU/i },
  { label: 'Memory', pattern: /RAM$/i },
  { label: 'Storage', pattern: /(NVMe|SSD)/i },
  { label: 'Bandwidth', pattern: /bandwidth/i },
  { label: 'Websites', pattern: /website/i },
  { label: 'Mailboxes', pattern: /^\d+ mailboxes/i },
];

function benefitIcon(title: string, fallback: LucideIcon): LucideIcon {
  const t = title.toLowerCase();
  if (/bill|inr|pric/.test(t)) return Receipt;
  if (/support|help|team/.test(t)) return Headphones;
  if (/india|locat|host/.test(t)) return MapPin;
  if (/portal|manage/.test(t)) return LayoutDashboard;
  if (/operating|system|access/.test(t)) return Terminal;
  if (/secur|safe|protect/.test(t)) return ShieldCheck;
  return fallback;
}

export function HostingProductPage(props: HostingProductPageProps) {
  const plans = props.plans.slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const entry = plans.reduce<PlanDefinition | undefined>(
    (low, plan) => (!low || plan.price_monthly_paise < low.price_monthly_paise ? plan : low),
    undefined,
  );
  const cities = props.regions.map((region) => region.label.split(',')[0]);
  const product = PRODUCT[plans[0]?.category ?? ''] ?? { path: '/vaulthost/services/', icon: Server, uses: [] };
  const cards = plans.map((plan) => ({
    id: plan.id,
    name: plan.name,
    monthlyPaise: plan.price_monthly_paise,
    annualPaise: plan.price_annual_paise || plan.price_monthly_paise,
    features: planFeatureLabels(plan.features),
    popular: Boolean(plan.is_popular),
    summary: planSummary(plan),
  }));
  const specs = SPEC_ROWS.filter((row) => cards.some((card) => card.features.some((feature) => row.pattern.test(feature))));
  const showSpecs = cards.length > 1 && specs.length > 1;

  return (
    <div className="v4-page min-h-screen bg-ink text-text-primary-v4">
      <VhHero
        crumbs={[{ href: '/vaulthost/', label: 'VaultHost' }, { href: product.path, label: props.eyebrow }]}
        eyebrow={props.eyebrow}
        icon={product.icon}
        title={<>{props.title} <span className="text-signal">{props.highlight}</span></>}
        description={props.description}
        actions={<><VhButton href="#plans">View plans</VhButton><VhButton href={props.quoteHref} secondary>Talk to sales</VhButton></>}
        aside={cards.length ? <PlanConfigurator plans={cards} title={`${props.eyebrow} · quick start`} options={props.options?.items} /> : undefined}
      >
        {entry ? (
          <p className="mt-8 text-sm text-text-secondary-v4">
            Starting at <span className="text-2xl font-bold text-text-primary-v4">{formatPaise(entry.price_annual_paise || entry.price_monthly_paise)}/mo</span>
            {entry.price_annual_paise && entry.price_annual_paise < entry.price_monthly_paise ? ' billed annually' : ''}
          </p>
        ) : null}
        <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-text-secondary-v4">
          {['INR billing', 'Local engineering support', cities.length ? `Hosted in ${cities.join(', ')}` : 'India-first hosting'].map((item) => (
            <li key={item} className="flex items-center gap-2"><Check className="h-4 w-4 text-signal" aria-hidden />{item}</li>
          ))}
        </ul>
      </VhHero>

      <VhSubnav
        label={props.eyebrow}
        links={[
          { href: '#plans', label: 'Plans' },
          ...(showSpecs ? [{ href: '#specs', label: 'Specifications' }] : []),
          { href: '#features', label: 'Features' },
          { href: '#platform', label: 'Platform' },
          { href: '#start', label: 'Getting started' },
          { href: '#faq', label: 'FAQ' },
        ]}
        cta={entry ? { href: `/vaulthost/checkout/?plan=${entry.id}&billing=monthly`, label: 'Get started' } : undefined}
      />

      <VhSection id="plans">
        <VhHeading center eyebrow="Pricing" title="Choose your plan" body={`Prices in INR. ${props.taxNote}.`} />
        {cards.length ? <HomePlanPicker hideTaxNote plans={cards} /> : (
          <p className="text-center text-text-secondary-v4">Plans are temporarily unavailable. Contact sales for current pricing.</p>
        )}
      </VhSection>

      {showSpecs ? (
        <VhSection id="specs" band>
          <VhHeading eyebrow="Specifications" title="Compare plans side by side" action={{ href: '/vaulthost/compare/', label: 'Full comparison' }} />
          <div className="vh-card overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-hairline text-xs uppercase tracking-wider text-text-muted-v4">
                  <th className="px-5 py-4">Plan</th>
                  {specs.map((row) => <th key={row.label} className="px-5 py-4">{row.label}</th>)}
                  <th className="px-5 py-4">Monthly</th>
                  <th className="px-5 py-4"><span className="sr-only">Order</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {cards.map((card) => (
                  <tr key={card.id}>
                    <td className="px-5 py-4 font-semibold text-text-primary-v4">{card.name}</td>
                    {specs.map((row) => <td key={row.label} className="px-5 py-4 text-text-secondary-v4">{card.features.find((feature) => row.pattern.test(feature)) ?? '—'}</td>)}
                    <td className="px-5 py-4 font-semibold tabular-nums text-text-primary-v4">{formatPaise(card.monthlyPaise)}</td>
                    <td className="px-5 py-4 text-right"><Link href={`/vaulthost/checkout/?plan=${card.id}&billing=monthly`} className="font-semibold text-signal">Order</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </VhSection>
      ) : null}

      <VhSection id="features" band={!showSpecs}>
        <VhHeading eyebrow="Features" title="Why VaultHost" body="Everything you need to launch and run your service, with a team behind it." />
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {props.benefits.map((benefit, index) => (
            <VhFeature key={benefit.title} icon={benefitIcon(benefit.title, index % 2 ? Gauge : product.icon)} title={benefit.title} body={benefit.body} />
          ))}
        </div>
      </VhSection>

      <VhSection id="platform" band={showSpecs}>
        <VhHeading eyebrow="Platform" title={`Built around how you use ${props.eyebrow.toLowerCase().replace('vps', 'VPS').replace('wordpress', 'WordPress')}`} />
        <FeatureTabs
          tabs={[
            ...(product.uses.length ? [{
              id: 'uses',
              label: 'Use cases',
              title: 'Made for real workloads',
              body: props.description,
              points: product.uses.map((use) => `${use.title}: ${use.body}`),
              link: { href: props.quoteHref, label: 'Ask sales to size a plan' },
              console: 'available plans',
              rows: cards.slice(0, 5).map((card): [string, string] => [card.name, `${formatPaise(card.monthlyPaise)}/mo`]),
            }] : []),
            {
              id: 'locations',
              label: 'Locations',
              title: 'Hosted in India',
              body: 'Choose your location at checkout. Other regions are available by quote.',
              points: props.regions.map((region) => region.label),
              link: { href: '/vaulthost/data-centers/', label: 'See all locations' },
              console: 'regions',
              rows: props.regions.map((region): [string, string] => [region.label.split(',')[0], region.id]),
            },
            ...(props.options ? [{
              id: 'options',
              label: props.options.title,
              title: props.options.title,
              body: 'Pick the option that fits your project when you place your order.',
              points: props.options.items,
              link: { href: '/vaulthost/kb/', label: 'Read the documentation' },
              console: props.options.title.toLowerCase(),
              rows: props.options.items.map((item): [string, string] => [item, 'Available']),
            }] : []),
            {
              id: 'manage',
              label: 'Management',
              title: 'Run it from one portal',
              body: 'Your services, invoices, and support requests live together in the customer portal.',
              points: ['Service status and access details', 'Invoices and renewals in INR', 'Support tickets with our engineers'],
              link: { href: '/portal/service/', label: 'Open the portal' },
              console: 'customer portal',
              rows: [['Services', 'Status and access'], ['Billing', 'Invoices and renewals'], ['Support', 'Tickets']],
            },
          ]}
        />
      </VhSection>

      <VhSection id="start" band={!showSpecs}>
        <VhHeading center eyebrow="Getting started" title="How to get started" />
        <VhSteps steps={props.steps} />
      </VhSection>

      <VhFaq faqs={props.faqs}>
        <div className="vh-card mt-8 p-5">
          <h3 className="text-sm font-semibold">Good to know</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-text-secondary-v4">
            {props.notes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </div>
      </VhFaq>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <h2 className="v4-display mb-6 text-2xl">Related products and resources</h2>
        <nav aria-label="Related pages" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {props.links.map((link) => (
            <Link key={link.href} href={link.href} className="vh-card vh-card-hover group flex items-center justify-between gap-3 p-4 text-sm font-medium">
              {link.label}<ArrowRight className="h-4 w-4 shrink-0 text-signal transition-transform group-hover:translate-x-1" aria-hidden />
            </Link>
          ))}
        </nav>
      </section>

      <VhCta
        title="Ready to get started?"
        body={`Support: ${CONTACT.email.support} · ${CONTACT.phone.primary}`}
        primary={entry ? { href: `/vaulthost/checkout/?plan=${entry.id}&billing=monthly`, label: 'Get started' } : { href: '/vaulthost/pricing/', label: 'View pricing' }}
        secondary={{ href: props.quoteHref, label: 'Request a quote' }}
      />
    </div>
  );
}
