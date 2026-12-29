import Link from 'next/link';
import {
  ArrowRight,
  Boxes,
  Brain,
  Cloud,
  Cpu,
  CreditCard,
  Database,
  FileCode2,
  Globe,
  HardDrive,
  Headphones,
  IndianRupee,
  KeyRound,
  Layers,
  Layout,
  LifeBuoy,
  Lock,
  Mail,
  MapPin,
  Network,
  Search,
  Server,
  Shield,
  ShieldCheck,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { planFeatureLabels } from '@/lib/platform/plan-copy';
import { HomePlanPicker } from '@/components/hosting/home-plan-picker';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_STAT_LABEL } from '@/lib/billing/catalogTaxPresentation';
import { listDomainTlds } from '@/lib/domains/catalog';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { getActivePlans, getPlan, paiseToRupees, type PlanCategory, type PlanDefinition } from '@/lib/platform/plan-registry';

const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');
const VPS_PLANS = getActivePlans('vps').slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const ENTRY_VPS = VPS_PLANS[0];
const TLDS = listDomainTlds();
const FEATURED_TLDS = [...TLDS.filter((row) => row.popular), ...TLDS.filter((row) => !row.popular)].slice(0, 5);
const REGION_NAMES = GA_REGIONS.map((region) => region.label.split(',')[0]).join(', ');

function cheapestActive(category: PlanCategory): PlanDefinition | undefined {
  const plans = getActivePlans(category).filter((plan) => plan.price_monthly_paise > 0);
  if (plans.length === 0) return undefined;
  return plans.reduce((lowest, plan) => (plan.price_monthly_paise < lowest.price_monthly_paise ? plan : lowest));
}

const HOSTING_FAMILIES: Array<{ category: PlanCategory; href: string; title: string; body: string; icon: LucideIcon }> = [
  { category: 'shared_hosting', href: '/vaulthost/shared/', title: 'Shared hosting', body: 'A simple home for business websites, blogs, and portfolios.', icon: Globe },
  { category: 'wordpress', href: '/vaulthost/wordpress/', title: 'Managed WordPress', body: 'WordPress hosting looked after by our engineering team.', icon: Layout },
  { category: 'vps', href: '/vaulthost/vps/', title: 'VPS hosting', body: 'Dedicated CPU, memory, and NVMe storage for apps and APIs.', icon: Cpu },
  { category: 'dedicated', href: '/vaulthost/dedicated/', title: 'Dedicated servers', body: 'Single-tenant hardware for demanding workloads.', icon: Server },
  { category: 'email_hosting', href: '/vaulthost/email/', title: 'Business email', body: 'Professional mailboxes on your own domain.', icon: Mail },
  { category: 'reseller', href: '/vaulthost/reseller/', title: 'Reseller hosting', body: 'Host your clients and grow your agency on VaultHost.', icon: Users },
];

const CLOUD_GROUPS: Array<{ title: string; items: Array<{ name: string; planId: string; href: string; body: string; icon: LucideIcon }> }> = [
  {
    title: 'Compute and apps',
    items: [
      { name: 'Workers', planId: 'workers-starter', href: '/vaulthost/workers/', body: 'Run small functions on your routes.', icon: Zap },
      { name: 'Pages', planId: 'pages-starter', href: '/vaulthost/pages/', body: 'Connect a Git repository to a site project.', icon: FileCode2 },
      { name: 'Containers', planId: 'containers-starter', href: '/vaulthost/containers/', body: 'Organize containerized workloads.', icon: Boxes },
      { name: 'AI Gateway', planId: 'ai-gateway-starter', href: '/vaulthost/ai-gateway/', body: 'Access AI models with managed API keys.', icon: Brain },
    ],
  },
  {
    title: 'Data and storage',
    items: [
      { name: 'Object storage', planId: 'storage-starter', href: '/vaulthost/storage/', body: 'Store files, assets, and uploads.', icon: HardDrive },
      { name: 'Managed databases', planId: 'db-starter', href: '/vaulthost/managed-databases/', body: 'PostgreSQL and MySQL for your apps.', icon: Database },
      { name: 'KV store', planId: 'kv-starter', href: '/vaulthost/kv/', body: 'Keep app configuration as key-value pairs.', icon: KeyRound },
      { name: 'Queues', planId: 'queues-starter', href: '/vaulthost/queues/', body: 'Hand off background jobs between services.', icon: Layers },
    ],
  },
  {
    title: 'Network and security',
    items: [
      { name: 'DNS', planId: 'dns-starter', href: '/vaulthost/dns/', body: 'Manage DNS zones and records.', icon: Network },
      { name: 'CDN', planId: 'cdn-starter', href: '/vaulthost/cdn/', body: 'Set caching rules for your origins.', icon: Cloud },
      { name: 'WAF', planId: 'waf-starter', href: '/vaulthost/waf/', body: 'Define protection policies for web traffic.', icon: ShieldCheck },
      { name: 'Tunnels', planId: 'tunnel-starter', href: '/vaulthost/tunnel/', body: 'Expose private services through a connector.', icon: Lock },
    ],
  },
];

const REASONS = [
  { icon: Shield, title: 'Data sovereignty', body: `Host in India with locations in ${REGION_NAMES}.` },
  { icon: IndianRupee, title: 'INR plus GST billing', body: 'Clear rupee pricing and invoices, with optional GSTIN for businesses.' },
  { icon: Headphones, title: 'Local engineering support', body: 'Reach engineers through Portal Support, email, or phone.' },
  { icon: KeyRound, title: 'Hands-on setup', body: 'Setup is staff-managed unless your service uses automated provisioning.' },
];

const STEPS = [
  { title: 'Choose a plan', body: 'Pick hosting, a domain, or a cloud service.' },
  { title: 'Configure', body: 'Select your location, operating system, and billing cycle.' },
  { title: 'Pay securely', body: 'Checkout is processed by Razorpay.' },
  { title: 'Go live', body: 'Your access details appear in the portal once setup is complete.' },
];

const PORTAL = [
  { icon: Server, title: 'Services', body: 'Access credentials, consoles, and service status.', href: '/portal/service/' },
  { icon: Globe, title: 'Domains', body: 'Renewals, DNS records, nameservers, and privacy.', href: '/portal/domains/' },
  { icon: Cloud, title: 'Cloud', body: 'Storage, databases, and app services.', href: '/portal/cloud/' },
  { icon: CreditCard, title: 'Billing', body: 'Invoices, payments, and renewals.', href: '/portal/billing/' },
  { icon: LifeBuoy, title: 'Portal Support', body: 'Open and track support tickets.', href: '/portal/support/' },
];

const FAQS = [
  { question: 'What can I buy on VaultHost?', answer: 'Shared hosting, WordPress, VPS, dedicated servers, business email, reseller hosting, domains, backups, and cloud services. Each product page explains what is included.' },
  { question: 'How is pricing set?', answer: `Every price comes from our plan registry and matches what you see at checkout. ${CATALOG_TAX_CARD_NOTE}.` },
  { question: 'Where can I host?', answer: `You can choose ${REGION_NAMES} at checkout. Other locations are available on request through sales.` },
  { question: 'How long does setup take?', answer: 'Setup is staff-managed unless automated provisioning is assigned to your service. You can follow progress in the portal, and access details appear there when setup is complete.' },
  { question: 'How do cloud services work?', answer: 'Each cloud service has its own dashboard in the portal. Some services need a backend connection that our team configures, and the dashboard shows the current status.' },
  {
    question: 'What uptime do you target?',
    answer: UPTIME_CLAIM
      ? `Our ${UPTIME_CLAIM.label.toLowerCase()} is ${renderClaimValue('uptime_sla')} (${UPTIME_CLAIM.status}). See the SLA page for full terms.`
      : 'See the SLA page for our availability terms.',
  },
  { question: 'How do I contact you?', answer: `Sales: ${CONTACT.email.sales}. Support: ${CONTACT.email.support} or ${CONTACT.phone.primary}.` },
];

function SectionHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-medium text-signal">{eyebrow}</p>
      <h2 className="mt-2 v4-display text-3xl sm:text-4xl text-text-primary-v4">{title}</h2>
      {body ? <p className="mt-3 text-base sm:text-lg text-text-secondary-v4">{body}</p> : null}
    </div>
  );
}

export default function VaultHostHomeContent() {
  const paidCatalogCount = getActivePlans().filter((plan) => plan.price_monthly_paise > 0).length;
  const addons = [
    { name: 'Daily backups', plan: getPlan('backup-daily'), href: '/vaulthost/backup/' },
    { name: 'SSL certificates', plan: getPlan('ssl-dv-starter'), href: '/vaulthost/ssl/' },
    { name: 'DDoS protection', plan: getPlan('ddos-protect-starter'), href: '/vaulthost/ddos/' },
    { name: 'Website builder', plan: getPlan('website-builder-starter'), href: '/vaulthost/website-builder/' },
  ].filter((item) => item.plan);

  return (
    <div className="v4-page bg-ink min-h-screen">
      <section className="relative overflow-hidden border-b border-hairline">
        <div aria-hidden className="pointer-events-none absolute -top-48 left-1/2 h-[28rem] w-[60rem] -translate-x-1/2 rounded-full bg-signal/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:px-8">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-hairline bg-ink-surface px-3 py-1 text-xs font-medium text-text-secondary-v4">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" /> VaultHost cloud and hosting
            </p>
            <h1 className="mt-6 v4-display text-4xl leading-[1.08] text-text-primary-v4 sm:text-5xl lg:text-6xl">
              Launch and run your business <span className="text-signal">online</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-text-secondary-v4">
              Domains, hosting, email, and cloud services in one account, with data sovereignty, INR plus GST billing, and local engineering support.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href={ENTRY_VPS ? `/vaulthost/checkout/?plan=${ENTRY_VPS.id}&billing=monthly` : '/vaulthost/pricing/'} className="v4-btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 text-sm">
                Get started <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/vaulthost/pricing/" className="v4-btn-secondary inline-flex items-center justify-center px-6 py-3 text-sm">View pricing</Link>
              <Link href="/contact/?intent=quote&product=vaulthost" className="inline-flex items-center justify-center px-4 py-3 text-sm text-text-secondary-v4 hover:text-text-primary-v4">Talk to sales</Link>
            </div>
          </div>

          <div className="rounded-3xl border border-hairline bg-ink-surface p-6 shadow-2xl sm:p-8">
            <Globe className="h-7 w-7 text-signal" aria-hidden />
            <h2 className="mt-4 text-2xl font-semibold text-text-primary-v4">Find your domain</h2>
            <p className="mt-1 text-sm text-text-secondary-v4">Search {TLDS.length} extensions at once.</p>
            <form action="/vaulthost/domains/" method="get" role="search" className="mt-5 flex flex-col gap-2 sm:flex-row">
              <label className="relative flex-1">
                <span className="sr-only">Domain name</span>
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted-v4" aria-hidden />
                <input name="q" required placeholder="yourbrand" autoComplete="off" spellCheck={false} className="w-full rounded-btn border border-hairline bg-ink py-3 pl-10 pr-3 text-text-primary-v4 focus:border-signal focus:outline-none" />
              </label>
              <button type="submit" className="v4-btn-primary px-5 py-3 text-sm">Search</button>
            </form>
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {FEATURED_TLDS.map((row) => (
                <Link key={row.planId} href={`/vaulthost/domains/${row.slug}/`} className="rounded-xl border border-hairline bg-ink px-3 py-2.5 hover:border-signal">
                  <span className="block font-semibold text-text-primary-v4">{row.tld}</span>
                  <span className="block text-xs text-text-muted-v4">{paiseToRupees(row.pricePaise)}/yr</span>
                </Link>
              ))}
              <Link href="/vaulthost/domains/#pricing" className="flex items-center justify-center rounded-xl border border-dashed border-hairline px-3 py-2.5 text-sm text-signal">All extensions</Link>
            </div>
            <div className="mt-5 flex flex-wrap gap-4 text-sm">
              <Link href="/vaulthost/domains/transfer/" className="text-text-secondary-v4 hover:text-text-primary-v4">Transfer a domain</Link>
              <Link href="/vaulthost/domains/whois/" className="text-text-secondary-v4 hover:text-text-primary-v4">WHOIS lookup</Link>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Platform overview" className="border-b border-hairline bg-ink-surface">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 text-center sm:px-6 lg:grid-cols-4 lg:px-8">
          {[
            { value: String(paidCatalogCount), label: 'Plans and domain extensions' },
            { value: String(GA_REGIONS.length), label: 'India hosting locations' },
            { value: UPTIME_CLAIM ? renderClaimValue('uptime_sla') : 'See SLA', label: UPTIME_CLAIM ? `${UPTIME_CLAIM.label} (${UPTIME_CLAIM.status})` : 'Uptime' },
            { value: 'INR', label: CATALOG_TAX_STAT_LABEL },
          ].map((stat) => (
            <div key={stat.label} className="flex flex-col-reverse">
              <dt className="mt-1 text-xs text-text-muted-v4 sm:text-sm">{stat.label}</dt>
              <dd className="text-2xl font-semibold text-text-primary-v4 sm:text-3xl">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="products" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeading eyebrow="Hosting" title="Hosting for every stage" body={`Start small and move up as you grow. ${CATALOG_TAX_CARD_NOTE}.`} />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {HOSTING_FAMILIES.map(({ icon: Icon, ...family }) => {
            const entry = cheapestActive(family.category);
            return (
              <Link key={family.category} href={family.href} className="group flex flex-col rounded-2xl border border-hairline bg-ink-surface p-6 transition-colors hover:border-signal/60">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-signal/10"><Icon className="h-5 w-5 text-signal" aria-hidden /></span>
                <h3 className="mt-5 text-xl font-medium text-text-primary-v4">{family.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary-v4">{family.body}</p>
                <div className="mt-6 flex items-center justify-between">
                  <span className="text-sm text-text-muted-v4">{entry ? <>From <span className="font-semibold text-text-primary-v4">{paiseToRupees(entry.price_monthly_paise)}</span>/mo</> : 'See plans'}</span>
                  <ArrowRight className="h-4 w-4 text-signal transition-transform group-hover:translate-x-1" aria-hidden />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {VPS_PLANS.length ? (
        <section className="border-y border-hairline bg-ink-surface/50">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
            <SectionHeading eyebrow="VPS" title="Pick the right server size" body="Upgrade whenever your workload grows." />
            <div className="mt-8">
              <HomePlanPicker
                plans={VPS_PLANS.map((plan) => ({
                  id: plan.id,
                  name: plan.name,
                  monthlyPaise: plan.price_monthly_paise,
                  annualPaise: plan.price_annual_paise,
                  features: planFeatureLabels(plan.features.filter((feature) => !/ddos/i.test(feature))),
                  popular: Boolean(plan.is_popular),
                }))}
              />
            </div>
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeading eyebrow="Cloud" title="Build more with cloud services" body="Add storage, databases, networking, and AI to the same account." />
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {CLOUD_GROUPS.map((group) => (
            <div key={group.title} className="rounded-2xl border border-hairline bg-ink-surface p-5">
              <h3 className="px-2 text-sm font-semibold uppercase tracking-wider text-text-muted-v4">{group.title}</h3>
              <ul className="mt-3 space-y-1">
                {group.items.map(({ icon: Icon, ...item }) => {
                  const plan = getPlan(item.planId);
                  return (
                    <li key={item.planId}>
                      <Link href={item.href} className="flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-ink-surface-2">
                        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-text-primary-v4">{item.name}</span>
                            {plan && plan.price_monthly_paise > 0 ? <span className="text-xs text-text-muted-v4">{paiseToRupees(plan.price_monthly_paise)}/mo</span> : null}
                          </span>
                          <span className="mt-0.5 block text-sm text-text-secondary-v4">{item.body}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-text-muted-v4">
          Each service page lists its current scope and setup requirements. <Link href="/vaulthost/cloud/" className="text-signal hover:underline">Explore all cloud services</Link>
        </p>
      </section>

      <section className="border-y border-hairline bg-ink-surface">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <SectionHeading eyebrow="Why VaultHost" title="Infrastructure with people behind it" />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {REASONS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="rounded-2xl border border-hairline bg-ink p-6">
                <Icon className="h-6 w-6 text-signal" aria-hidden />
                <h3 className="mt-4 text-lg font-medium text-text-primary-v4">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{body}</p>
              </div>
            ))}
          </div>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-signal/15 text-sm font-semibold text-signal">{i + 1}</span>
                <div>
                  <h3 className="font-medium text-text-primary-v4">{step.title}</h3>
                  <p className="mt-1 text-sm text-text-secondary-v4">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeading eyebrow="Customer portal" title="One place to manage everything" />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {PORTAL.map(({ icon: Icon, title, body, href }) => (
            <Link key={title} href={href} className="rounded-2xl border border-hairline p-5 transition-colors hover:border-signal/60">
              <Icon className="h-5 w-5 text-signal" aria-hidden />
              <h3 className="mt-3 font-medium text-text-primary-v4">{title}</h3>
              <p className="mt-1 text-sm text-text-secondary-v4">{body}</p>
            </Link>
          ))}
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-hairline bg-ink-surface p-6">
            <h3 className="text-lg font-medium text-text-primary-v4">Add-ons</h3>
            <ul className="mt-4 divide-y divide-hairline">
              {addons.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="flex justify-between py-3 text-sm hover:text-signal">
                    <span className="text-text-primary-v4">{item.name}</span>
                    <span className="text-text-muted-v4">{paiseToRupees(item.plan!.price_monthly_paise)}/mo</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-5 text-sm">
              <Link href="/vaulthost/addons/" className="text-signal">All add-ons</Link>
              <Link href="/vaulthost/retainers/" className="text-signal">Engineering retainers</Link>
            </div>
          </div>
          <div className="rounded-2xl border border-hairline bg-ink-surface p-6">
            <h3 className="text-lg font-medium text-text-primary-v4">Locations</h3>
            <ul className="mt-4 space-y-3">
              {GA_REGIONS.map((region) => (
                <li key={region.id} className="flex items-start gap-3 text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden />
                  <span className="text-text-primary-v4">{region.label}</span>
                </li>
              ))}
            </ul>
            {EDGE_CLAIM ? <p className="mt-4 text-xs text-text-muted-v4">{EDGE_CLAIM.label}: {renderClaimValue('edge_locations')} ({EDGE_CLAIM.status})</p> : null}
            <div className="mt-4 flex gap-5 text-sm">
              <Link href="/vaulthost/data-centers/" className="text-signal">Data centers</Link>
              <Link href="/vaulthost/status/" className="text-signal">System status</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-hairline bg-ink-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <h2 className="v4-display text-2xl text-text-primary-v4 sm:text-3xl">Our offices</h2>
          <p className="mt-1 text-sm text-text-muted-v4">Visits by appointment.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {OFFICES.map((office) => (
              <div key={office.id} className="rounded-xl border border-hairline bg-ink p-4">
                <p className="font-medium text-text-primary-v4">{office.city}</p>
                <p className="text-xs text-text-secondary-v4">{office.region}, {office.country}</p>
                <p className="mt-1 text-xs text-text-muted-v4">{office.focus}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeading eyebrow="FAQ" title="Frequently asked questions" />
        <div className="mt-8 divide-y divide-hairline border-y border-hairline">
          {FAQS.map((item) => (
            <details key={item.question} className="group py-4">
              <summary className="flex cursor-pointer list-none justify-between gap-4 font-medium text-text-primary-v4">
                {item.question}
                <span className="text-signal transition-transform group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-signal/30 bg-signal/10 px-6 py-12 text-center sm:px-12">
          <h2 className="v4-display text-3xl text-text-primary-v4 sm:text-4xl">Ready to get started?</h2>
          <p className="mx-auto mt-3 max-w-xl text-text-secondary-v4">Create an account or choose a plan. Our team is here if you need help sizing it.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/vaulthost/pricing/" className="v4-btn-primary inline-flex items-center justify-center gap-2 px-7 py-3 text-sm">Browse plans <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/portal/signup/" className="v4-btn-secondary inline-flex items-center justify-center px-7 py-3 text-sm">Create account</Link>
          </div>
          <p className="mt-6 text-sm text-text-muted-v4">
            {CONTACT.email.support} · {CONTACT.phone.primary} · <a href={CONTACT.whatsapp.url} className="text-signal">WhatsApp</a>
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-5 text-sm">
            <Link href="/vaulthost/compare/" className="text-text-secondary-v4 hover:text-text-primary-v4">Compare plans</Link>
            <Link href="/vaulthost/services/" className="text-text-secondary-v4 hover:text-text-primary-v4">All services</Link>
            <Link href="/contact/" className="text-text-secondary-v4 hover:text-text-primary-v4">Contact sales</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
