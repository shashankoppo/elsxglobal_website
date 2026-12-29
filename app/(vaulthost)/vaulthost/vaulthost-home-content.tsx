import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Check,
  Cloud,
  Globe,
  Headphones,
  IndianRupee,
  KeyRound,
  Layers,
  MapPin,
  Server,
  Shield,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_STAT_LABEL } from '@/lib/billing/catalogTaxPresentation';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { planFeatureLabels } from '@/lib/platform/plan-copy';
import {
  getActivePlans,
  getPlan,
  paiseToRupees,
  type PlanCategory,
  type PlanDefinition,
} from '@/lib/platform/plan-registry';

const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');
const VPS_PLANS = getActivePlans('vps')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const ENTRY_VPS = VPS_PLANS[0];
const REGION_NAMES = GA_REGIONS.map((region) => region.label.split(',')[0]).join(', ');

function publicFeatures(features: string[]): string[] {
  return planFeatureLabels(features.filter((feature) => !/ddos/i.test(feature)));
}

function cheapestActive(category: PlanCategory): PlanDefinition | undefined {
  const plans = getActivePlans(category).filter((plan) => plan.price_monthly_paise > 0);
  if (plans.length === 0) return undefined;
  return plans.reduce((lowest, plan) =>
    plan.price_monthly_paise < lowest.price_monthly_paise ? plan : lowest
  );
}

const HOSTING_FAMILIES: Array<{ category: PlanCategory; href: string; title: string; runtime: string }> = [
  { category: 'shared_hosting', href: '/vaulthost/shared/', title: 'Shared hosting', runtime: 'A simple home for business websites, blogs, and portfolios, with setup handled by our team.' },
  { category: 'wordpress', href: '/vaulthost/wordpress/', title: 'Managed WordPress', runtime: 'WordPress hosting with setup and updates looked after by our engineering team.' },
  { category: 'vps', href: '/vaulthost/vps/', title: 'VPS compute', runtime: 'Virtual private servers with NVMe storage for apps, APIs, and databases.' },
  { category: 'dedicated', href: '/vaulthost/dedicated/', title: 'Dedicated metal', runtime: 'Single-tenant bare-metal hardware. Custom RAM and storage builds are arranged with sales.' },
  { category: 'email_hosting', href: '/vaulthost/email/', title: 'Business email', runtime: 'Professional mailboxes on your own domain, priced per plan.' },
  { category: 'reseller', href: '/vaulthost/reseller/', title: 'Reseller', runtime: 'Host your clients and grow your agency on VaultHost infrastructure.' },
];

const VPS_USE: Record<string, string> = {
  'vps-nano': 'An entry server for small apps, staging, and development.',
  'vps-standard': 'A balanced server for production apps and APIs.',
  'vps-pro': 'More resources for databases and busy websites.',
  'vps-elite': 'Our largest VPS for demanding workloads.',
};

const DESK_ROWS: Array<{ name: string; planId: string; href: string; ships: string }> = [
  { name: 'Object storage', planId: 'storage-starter', href: '/vaulthost/storage/', ships: 'Store files, assets, and uploads in private buckets.' },
  { name: 'Managed databases', planId: 'db-starter', href: '/vaulthost/managed-databases/', ships: 'PostgreSQL 17 or MySQL 8, with connection details delivered after setup.' },
  { name: 'Workers', planId: 'workers-starter', href: '/vaulthost/workers/', ships: 'Create and manage lightweight worker scripts for your routes.' },
  { name: 'Pages', planId: 'pages-starter', href: '/vaulthost/pages/', ships: 'Connect a Git repository to a frontend project.' },
  { name: 'Queues', planId: 'queues-starter', href: '/vaulthost/queues/', ships: 'Configure message queues for background jobs.' },
  { name: 'KV', planId: 'kv-starter', href: '/vaulthost/kv/', ships: 'Keep application configuration as key-value pairs.' },
  { name: 'Tunnels', planId: 'tunnel-starter', href: '/vaulthost/tunnel/', ships: 'Expose private services through a secure connector.' },
  { name: 'CDN policy', planId: 'cdn-starter', href: '/vaulthost/cdn/', ships: 'Set caching rules for your origins (beta).' },
  { name: 'WAF policy', planId: 'waf-starter', href: '/vaulthost/waf/', ships: 'Define protection policies for web traffic (beta).' },
  { name: 'DNS zones', planId: 'dns-starter', href: '/vaulthost/dns/', ships: 'Manage DNS zones and records. Zones go live after nameserver delegation.' },
  { name: 'Containers', planId: 'containers-starter', href: '/vaulthost/containers/', ships: 'Organize container workloads in namespaces.' },
  { name: 'AI Gateway', planId: 'ai-gateway-starter', href: '/vaulthost/ai-gateway/', ships: 'Access AI models with managed API keys.' },
];

const CHECKOUT_STEPS = [
  { label: '1. Choose your plan', detail: 'Pick a hosting plan or cloud service, or build a custom server with the compute calculator on the pricing page.' },
  { label: '2. Configure your order', detail: 'Select your billing cycle, location, operating system, and hostname. You can also add an SSH key and your GSTIN.' },
  { label: '3. Pay in INR plus GST', detail: 'Prices are in INR and tax follows your billing country. Payments are processed securely by Razorpay.' },
  { label: '4. Receive your access', detail: 'Setup is staff-managed unless automated provisioning is assigned. Your credentials appear in the portal once setup is complete.' },
];

const PORTAL_DESKS = [
  { title: 'Hosting services', detail: 'View your plan, hostname, status, location, and billing cycle. Credentials, SSH details, and the browser console appear once they are delivered.', href: '/portal/service/' },
  { title: 'Cloud console', detail: 'Create and manage storage, databases, workers, pages, queues, KV, tunnels, DNS, CDN, WAF, containers, and AI keys, with live status for each service.', href: '/portal/cloud/' },
  { title: 'Billing and invoices', detail: 'Review invoices, payments, and renewals. Invoices settle in INR, and tax follows your billing country.', href: '/portal/billing/' },
  { title: 'Support tickets', detail: `Open and track requests in Portal Support, or reach us at ${CONTACT.email.support} or ${CONTACT.phone.primary}.`, href: '/portal/support/' },
];

const FAQS = [
  { question: 'What can I buy on VaultHost today?', answer: 'Shared hosting, WordPress, VPS, Dedicated Metal, email, reseller hosting, backups, website builder, support retainers, cloud services, and domain registrations.' },
  { question: 'Where do the rupee figures come from?', answer: `Every price comes from our plan registry and matches what you see at checkout. ${CATALOG_TAX_CARD_NOTE}.` },
  { question: 'Which cities can I pick at hosting checkout?', answer: `You can choose ${REGION_NAMES}. Other locations are available on request through sales.` },
  { question: 'How do cloud services work?', answer: 'Each cloud service has its own console in the portal. Some services need a backend connection that our team configures, and the console shows the current status.' },
  {
    question: 'What uptime and edge footprint do you publish?',
    answer: UPTIME_CLAIM && EDGE_CLAIM
      ? `${UPTIME_CLAIM.label} is ${renderClaimValue('uptime_sla')} (${UPTIME_CLAIM.status}). ${EDGE_CLAIM.label} is ${renderClaimValue('edge_locations')} (${EDGE_CLAIM.status}).`
      : 'See the SLA page for our availability terms.',
  },
  { question: 'How do I get help before or after I pay?', answer: `Sales: ${CONTACT.email.sales}. Support: ${CONTACT.email.support}, ${CONTACT.phone.primary}, or ${CONTACT.phone.secondary}. Office visits are by appointment.` },
];

const REASONS = [
  { icon: Shield, title: 'Data sovereignty', body: 'India-first hosting and account control, so your workloads and account data stay close to home.' },
  { icon: IndianRupee, title: 'INR plus GST', body: 'Clear rupee pricing and invoices, with optional GSTIN for businesses. Payments are processed by Razorpay.' },
  { icon: Headphones, title: 'Local engineering support', body: `Reach our engineers through Portal Support, ${CONTACT.email.support}, or ${CONTACT.phone.primary}.` },
  { icon: MapPin, title: 'India hosting locations', body: `Choose ${REGION_NAMES} at checkout. Other regions are available by quote.` },
  { icon: KeyRound, title: 'Hands-on setup', body: 'Our team provisions your service and delivers credentials in the portal unless automated provisioning is assigned.' },
  { icon: Server, title: 'Premium infrastructure', body: 'Premium India-first infrastructure operated with ISO 27001-aligned practices.' },
];

export default function VaultHostHomeContent() {
  const dedicated = getPlan('dedicated-metal');
  const wordpress = getPlan('wordpress-managed');
  const backup = getPlan('backup-daily');
  const paidCatalogCount = getActivePlans().filter((plan) => plan.price_monthly_paise > 0).length;

  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultHost"
        eyebrowIcon="server"
        title={
          <>
            Data stays on this platform.{' '}
            <span className="text-signal">INR invoices. Local engineering support.</span>
          </>
        }
        description="VaultHost is premium India-first hosting and cloud infrastructure. Run websites, VPS, dedicated servers, and cloud services with data sovereignty, INR plus GST billing, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={ENTRY_VPS ? `/vaulthost/checkout/?plan=${ENTRY_VPS.id}&billing=monthly` : '/vaulthost/pricing/'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Get started <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/vaulthost/pricing/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium">
            See pricing
          </Link>
          <Link
            href="/contact/?intent=quote&product=vaulthost"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn border border-hairline bg-ink-surface text-sm text-text-secondary-v4 hover:text-signal transition-colors"
          >
            Ask sales to size a plan
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 text-center">
            {[
              { value: 'INR', label: CATALOG_TAX_STAT_LABEL },
              { value: String(GA_REGIONS.length), label: 'India hosting locations' },
              { value: EDGE_CLAIM ? renderClaimValue('edge_locations') : 'Regional', label: EDGE_CLAIM ? `${EDGE_CLAIM.label} · ${EDGE_CLAIM.status}` : 'Edge footprint' },
              { value: UPTIME_CLAIM ? renderClaimValue('uptime_sla') : 'See SLA', label: UPTIME_CLAIM ? `${UPTIME_CLAIM.label} · ${UPTIME_CLAIM.status}` : 'Platform uptime' },
            ].map((stat) => (
              <div key={stat.label}>
                <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{stat.value}</div>
                <div className="text-xs sm:text-sm text-text-muted-v4">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">Why teams buy VaultHost</h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Infrastructure built for Indian businesses, with engineers who help you run it.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {REASONS.map(({ icon: Icon, title, body }, index) => (
              <ScrollReveal key={title} delay={index * 0.1}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  <Icon className="w-8 h-8 text-signal mb-4" />
                  <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{title}</h3>
                  <p className="text-text-secondary-v4">{body}</p>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </div>

      <div id="products" className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">Hosting families you can order</h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Starting prices for each hosting family. {CATALOG_TAX_CARD_NOTE}.
              {paidCatalogCount > 0 ? ` Browse all ${paidCatalogCount} plans on the pricing page.` : ''}
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {HOSTING_FAMILIES.map((family) => {
              const entry = cheapestActive(family.category);
              return (
                <Link key={family.category} href={family.href} className="group block h-full">
                  <PanelCard className="v4-panel h-full flex flex-col p-6 group-hover:border-signal/40 transition-colors">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <h3 className="text-xl font-medium text-text-primary-v4 group-hover:text-signal">{family.title}</h3>
                      <span className="text-sm font-mono text-signal shrink-0">{entry ? `${paiseToRupees(entry.price_monthly_paise)}/mo` : 'Quote'}</span>
                    </div>
                    <p className="text-sm text-text-secondary-v4 leading-relaxed flex-1">{family.runtime}</p>
                    {entry ? <p className="mt-3 text-xs text-text-muted-v4">Starting with {entry.name}</p> : null}
                    <span className="mt-4 inline-flex items-center gap-1 text-sm text-signal">
                      View plans <ArrowRight className="h-4 w-4" />
                    </span>
                  </PanelCard>
                </Link>
              );
            })}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-4 text-sm">
            <Link href="/vaulthost/addons/" className="inline-flex items-center gap-1 text-signal">Add-ons and backups <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/vaulthost/domains/" className="inline-flex items-center gap-1 text-signal">Domains <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-1 text-signal">Support and DevOps retainers <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">VPS plans</h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              VPS is where most teams start.
              {dedicated ? ` Dedicated Metal starts at ${paiseToRupees(dedicated.price_monthly_paise)}/mo` : ''}
              {wordpress ? `${dedicated ? ' and' : ''} WordPress is ${paiseToRupees(wordpress.price_monthly_paise)}/mo.` : dedicated ? '.' : ''}
            </p>
          </ScrollReveal>
          {VPS_PLANS.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {VPS_PLANS.map((plan) => (
                <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                  <p className="text-xs uppercase tracking-wider text-signal font-mono">{plan.is_popular ? 'VPS · popular' : 'VPS'}</p>
                  <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                  <p className="text-sm text-text-secondary-v4 mt-2">{VPS_USE[plan.id] ?? 'Virtual private server for your workloads.'}</p>
                  <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                    <div>
                      <div className="text-3xl font-semibold text-text-primary-v4">
                        {paiseToRupees(plan.price_monthly_paise)}
                        <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                      </div>
                      <p className="text-xs text-text-muted-v4 mt-1">Billed monthly</p>
                    </div>
                    <div>
                      <div className="text-xl font-semibold text-text-primary-v4">
                        {paiseToRupees(plan.price_annual_paise)}
                        <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                      </div>
                      <p className="text-xs text-text-muted-v4 mt-1">Billed annually</p>
                    </div>
                  </div>
                  <ul className="mt-6 space-y-2">
                    {publicFeatures(plan.features).map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                        <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-8 flex flex-col sm:flex-row gap-3">
                    <Link href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium">
                      Order monthly <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link href={`/vaulthost/checkout/?plan=${plan.id}&billing=annual`} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium">
                      Order annual
                    </Link>
                  </div>
                </PanelCard>
              ))}
            </div>
          ) : (
            <PanelCard className="v4-panel p-6 max-w-3xl mx-auto">
              <p className="text-sm text-text-secondary-v4">VPS plans are temporarily unavailable. Contact sales for current pricing.</p>
            </PanelCard>
          )}
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">Cloud services</h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Storage, data, compute, networking, and AI services managed from your portal. {CATALOG_TAX_CARD_NOTE}.
            </p>
          </ScrollReveal>
          <div className="overflow-x-auto rounded-2xl border border-hairline bg-ink">
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-hairline bg-ink-surface-2 text-text-muted-v4 uppercase tracking-wider text-[11px]">
                  <th className="py-4 px-5">Service</th>
                  <th className="py-4 px-5">Starter plan</th>
                  <th className="py-4 px-5">Price</th>
                  <th className="py-4 px-5">What it does</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {DESK_ROWS.map((desk) => {
                  const plan = getPlan(desk.planId);
                  return (
                    <tr key={desk.planId} className="hover:bg-ink-surface/40">
                      <td className="py-4 px-5 font-semibold text-text-primary-v4">
                        <Link href={desk.href} className="hover:text-signal">{desk.name}</Link>
                      </td>
                      <td className="py-4 px-5 text-text-secondary-v4">{plan?.name ?? '—'}</td>
                      <td className="py-4 px-5 text-signal whitespace-nowrap">
                        {plan && plan.price_monthly_paise > 0 ? `${paiseToRupees(plan.price_monthly_paise)}/mo` : 'Quote'}
                      </td>
                      <td className="py-4 px-5 text-text-secondary-v4">{desk.ships}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-4 text-sm">
            <Link href="/vaulthost/cloud/" className="inline-flex items-center gap-1 text-signal">Explore all cloud services <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/vaulthost/serverless/" className="inline-flex items-center gap-1 text-signal">Serverless <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">How ordering works</h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">From choosing a plan to receiving your access details.</p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {CHECKOUT_STEPS.map((item) => (
              <PanelCard key={item.label} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.label}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">India locations</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="text-text-primary-v4">{region.label}</span>
                    <span className="block text-xs text-text-muted-v4 mt-0.5">{region.description}</span>
                  </li>
                ))}
              </ul>
              <Link href="/vaulthost/data-centers/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Data centers <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Related services</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li><Link href="/vaulthost/backup/" className="text-text-primary-v4 hover:text-signal">Daily backups</Link>{backup ? ` from ${paiseToRupees(backup.price_monthly_paise)}/mo` : ''} for your hosting services.</li>
                <li><Link href="/vaulthost/domains/" className="text-text-primary-v4 hover:text-signal">Domains</Link> can be searched, registered, and managed on the domains page.</li>
                <li><Link href="/vaulthost/ssl/" className="text-text-primary-v4 hover:text-signal">SSL certificates</Link> for your websites.</li>
                <li><Link href="/vaulthost/ddos/" className="text-text-primary-v4 hover:text-signal">DDoS protection</Link> support for your services.</li>
                <li><Link href="/vaulthost/pricing/?category=cloud" className="text-text-primary-v4 hover:text-signal">Custom compute</Link> lets you choose your own CPU, memory, and storage.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">Everything in your customer portal</h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">Manage your services, cloud resources, billing, and support in one place.</p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PORTAL_DESKS.map((desk) => (
              <PanelCard key={desk.title} className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-2">{desk.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{desk.detail}</p>
                <Link href={desk.href} className="mt-4 inline-flex items-center gap-1 text-sm text-signal">
                  Open {desk.title.toLowerCase()} <ArrowRight className="h-4 w-4" />
                </Link>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <Layers className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Controlled operations</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Sensitive administrative actions go through our Action Gateway. Low-risk actions are audit-logged, medium-risk actions need admin approval, and critical actions need approval from two separate admins.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Cloud className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Good to know</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4">
                <li>Each product page lists what is included and how setup works.</li>
                <li>CDN and WAF are in beta, and cloud consoles show the current status of each service.</li>
                <li>Orders are non-refundable once placed. Contact sales if you need help choosing.</li>
                {UPTIME_CLAIM ? <li>{UPTIME_CLAIM.label} is {renderClaimValue('uptime_sla')} ({UPTIME_CLAIM.status}).</li> : null}
                {EDGE_CLAIM ? <li>{EDGE_CLAIM.label} is {renderClaimValue('edge_locations')} ({EDGE_CLAIM.status}).</li> : null}
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <h2 className="v4-display text-2xl sm:text-3xl lg:text-4xl font-bold text-text-primary-v4">Offices you can reach</h2>
              <p className="text-xs sm:text-sm text-text-muted-v4 mt-1">Visits are by appointment.</p>
            </div>
            <Link href="/vaulthost/status/" className="inline-flex items-center gap-1.5 text-xs font-mono text-signal hover:underline">
              System status <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            {OFFICES.map((office) => (
              <div key={office.id} className="p-4 rounded-2xl bg-ink border border-hairline space-y-1">
                <div className="font-semibold text-text-primary-v4">{office.city}</div>
                <div className="text-xs text-text-secondary-v4">{office.region}, {office.country}</div>
                <div className="text-xs text-text-muted-v4">{office.focus}</div>
                <div className="text-xs text-signal">{office.timezone}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-10">Frequently asked questions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="v4-panel p-6">
                <h3 className="text-base font-medium text-text-primary-v4 mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <PanelCard className="v4-panel p-8 sm:p-10 text-center">
            <Globe className="w-8 h-8 text-signal mx-auto mb-4" />
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">Start with VaultHost</h2>
            <p className="text-text-secondary-v4 max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
              Choose a plan, pay in INR plus GST, and manage your service from the customer portal.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3.5 justify-center">
              <Link href="/vaulthost/pricing/" className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-primary text-sm font-semibold">
                View pricing <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/portal/signup/" className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-btn v4-btn-secondary text-sm font-medium">
                Create a portal account
              </Link>
            </div>
            <p className="mt-6 text-sm text-text-muted-v4">
              Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}
            </p>
            <p className="mt-2 text-sm text-text-muted-v4">
              Sales: {CONTACT.email.sales} · <a href={CONTACT.whatsapp.url} className="hover:text-signal">WhatsApp</a>
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
              <Link href="/vaulthost/compare/" className="inline-flex items-center gap-1 text-signal">Compare plans <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/vaulthost/services/" className="inline-flex items-center gap-1 text-signal">All services <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/contact/" className="inline-flex items-center gap-1 text-signal">Contact sales <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </PanelCard>
        </div>
      </div>
    </div>
  );
}
