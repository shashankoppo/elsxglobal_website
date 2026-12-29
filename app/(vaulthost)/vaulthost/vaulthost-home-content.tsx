import Link from 'next/link';
import { HomePlanPicker } from '@/components/hosting/home-plan-picker';
import { FeatureTabs, PlanConfigurator, ProductExplorer } from '@/components/vaulthost/interactive-kit';
import { VhButton, VhCta, VhFaq, VhFeature, VhHeading, VhHero, VhSection, VhStats, VhSteps, VhSubnav } from '@/components/vaulthost/kit';
import {
  ArrowRight,
  Cloud,
  Cpu,
  Globe,
  Headphones,
  IndianRupee,
  KeyRound,
  Layers,
  Mail,
  MapPin,
  Server,
  Shield,
  Users,
  type LucideIcon,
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

const FAMILY_ICONS: Partial<Record<PlanCategory, LucideIcon>> = {
  shared_hosting: Globe,
  wordpress: Layers,
  vps: Server,
  dedicated: Cpu,
  email_hosting: Mail,
  reseller: Users,
};

const DESK_GROUP: Record<string, string> = {
  'storage-starter': 'Data',
  'db-starter': 'Data',
  'kv-starter': 'Data',
  'workers-starter': 'Compute',
  'pages-starter': 'Compute',
  'queues-starter': 'Compute',
  'containers-starter': 'Compute',
  'tunnel-starter': 'Network',
  'cdn-starter': 'Network',
  'waf-starter': 'Network',
  'dns-starter': 'Network',
  'ai-gateway-starter': 'AI',
};

const PORTAL_POINTS: string[][] = [
  ['Plan, hostname, status, and location', 'SSH and browser console access', 'Renewal dates at a glance'],
  ['Storage, databases, and KV', 'Workers, pages, and containers', 'DNS, tunnels, and AI keys'],
  ['Invoices and payment history', 'Upcoming renewals', 'INR settlement'],
  ['Open and track tickets', 'Email and phone support', 'Engineers who know your setup'],
];

const PORTAL_ROWS: Array<Array<[string, string]>> = [
  [['Service overview', 'Plan and status'], ['Access', 'SSH and console'], ['Lifecycle', 'Renewal dates']],
  [['Data', 'Storage, databases, KV'], ['Apps', 'Workers, pages, containers'], ['Network and AI', 'DNS, tunnels, AI keys']],
  [['Invoices', 'History and downloads'], ['Renewals', 'Upcoming charges'], ['Currency', 'INR']],
  [['Tickets', 'Open and track'], ['Email', CONTACT.email.support], ['Phone', CONTACT.phone.primary]],
];

export default function VaultHostHomeContent() {
  const dedicated = getPlan('dedicated-metal');
  const wordpress = getPlan('wordpress-managed');
  const backup = getPlan('backup-daily');
  const paidCatalogCount = getActivePlans().filter((plan) => plan.price_monthly_paise > 0).length;
  const vpsCards = VPS_PLANS.map((plan) => ({
    id: plan.id,
    name: plan.name,
    monthlyPaise: plan.price_monthly_paise,
    annualPaise: plan.price_annual_paise || plan.price_monthly_paise,
    features: publicFeatures(plan.features),
    popular: Boolean(plan.is_popular),
    summary: VPS_USE[plan.id] ?? 'Virtual private server for your workloads.',
  }));
  const families = HOSTING_FAMILIES.map((family) => ({ ...family, entry: cheapestActive(family.category) }));

  return (
    <div className="v4-page bg-ink min-h-screen">
      <VhHero
        eyebrow="VaultHost Cloud"
        icon={Cloud}
        title={<>Data stays on this platform. <span className="text-signal">INR invoices. Local engineering support.</span></>}
        description="VaultHost is premium India-first hosting and cloud infrastructure. Run websites, VPS, dedicated servers, and cloud services with data sovereignty, INR plus GST billing, and local engineering support."
        actions={
          <>
            <VhButton href={ENTRY_VPS ? `/vaulthost/checkout/?plan=${ENTRY_VPS.id}&billing=monthly` : '/vaulthost/pricing/'}>Get started</VhButton>
            <VhButton href="/vaulthost/pricing/" secondary>See pricing</VhButton>
            <Link href="/contact/?intent=quote&product=vaulthost" className="inline-flex items-center justify-center px-3 py-3 text-sm font-semibold text-text-secondary-v4 hover:text-signal">Ask sales to size a plan</Link>
          </>
        }
        aside={vpsCards.length ? <PlanConfigurator plans={vpsCards} title="vaulthost / compute" options={GA_REGIONS.map((region) => region.label.split(',')[0])} /> : undefined}
      >
        <div className="mt-8 flex flex-wrap gap-2">
          {families.slice(0, 5).map((family) => (
            <Link key={family.category} href={family.href} className="vh-chip">{family.title}</Link>
          ))}
        </div>
      </VhHero>

      <VhStats
        stats={[
          { value: 'INR', label: CATALOG_TAX_STAT_LABEL },
          { value: String(GA_REGIONS.length), label: 'India hosting locations' },
          { value: EDGE_CLAIM ? renderClaimValue('edge_locations') : 'Regional', label: EDGE_CLAIM ? `${EDGE_CLAIM.label} · ${EDGE_CLAIM.status}` : 'Edge footprint' },
          { value: UPTIME_CLAIM ? renderClaimValue('uptime_sla') : 'See SLA', label: UPTIME_CLAIM ? `${UPTIME_CLAIM.label} · ${UPTIME_CLAIM.status}` : 'Platform uptime' },
        ]}
      />

      <VhSubnav
        label="VaultHost"
        links={[
          { href: '#products', label: 'Hosting' },
          { href: '#vps', label: 'VPS plans' },
          { href: '#cloud', label: 'Cloud services' },
          { href: '#why', label: 'Why VaultHost' },
          { href: '#portal', label: 'Portal' },
          { href: '#ordering', label: 'Ordering' },
          { href: '#faq', label: 'FAQ' },
        ]}
        cta={{ href: '/vaulthost/pricing/', label: 'View pricing' }}
      />

      <VhSection id="products">
        <VhHeading
          eyebrow="Hosting"
          title="Hosting families you can order"
          body={`Starting prices for each hosting family. ${CATALOG_TAX_CARD_NOTE}.${paidCatalogCount > 0 ? ` Browse all ${paidCatalogCount} plans on the pricing page.` : ''}`}
          action={{ href: '/vaulthost/compare/', label: 'Compare plans' }}
        />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {families.map((family) => {
            const Icon = FAMILY_ICONS[family.category] ?? Server;
            return (
              <Link key={family.category} href={family.href} className="vh-card vh-card-hover group flex flex-col overflow-hidden p-7">
                <div className="flex items-center justify-between">
                  <span className="vh-icon"><Icon className="h-5 w-5" aria-hidden /></span>
                  <ArrowRight className="h-5 w-5 text-text-muted-v4 transition-all group-hover:translate-x-1 group-hover:text-signal" aria-hidden />
                </div>
                <h3 className="mt-6 text-xl font-semibold text-text-primary-v4">{family.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary-v4">{family.runtime}</p>
                <div className="mt-6 border-t border-hairline pt-4">
                  <p className="text-sm text-text-muted-v4">From <span className="text-xl font-bold text-text-primary-v4">{family.entry ? paiseToRupees(family.entry.price_monthly_paise) : 'Quote'}</span>{family.entry ? '/mo' : ''}</p>
                  {family.entry ? <p className="mt-0.5 text-xs text-text-muted-v4">Starting with {family.entry.name}</p> : null}
                </div>
              </Link>
            );
          })}
        </div>
        <div className="mt-8 flex flex-wrap gap-2">
          {[
            ['/vaulthost/domains/', 'Domains'],
            ['/vaulthost/addons/', 'Add-ons and backups'],
            ['/vaulthost/ssl/', 'SSL certificates'],
            ['/vaulthost/ddos/', 'DDoS protection'],
            ['/vaulthost/retainers/', 'Support and DevOps retainers'],
            ['/vaulthost/pricing/?category=cloud', 'Custom compute'],
            ['/vaulthost/backup/', backup ? `Daily backups from ${paiseToRupees(backup.price_monthly_paise)}/mo` : 'Daily backups'],
          ].map(([href, label]) => <Link key={href} href={href} className="vh-chip">{label}</Link>)}
        </div>
      </VhSection>

      <VhSection id="vps" band>
        <VhHeading
          center
          eyebrow="Compute"
          title="VPS plans"
          body={`VPS is where most teams start.${dedicated ? ` Dedicated Metal starts at ${paiseToRupees(dedicated.price_monthly_paise)}/mo` : ''}${wordpress ? `${dedicated ? ' and' : ''} WordPress is ${paiseToRupees(wordpress.price_monthly_paise)}/mo.` : dedicated ? '.' : ''}`}
        />
        {vpsCards.length > 0 ? <HomePlanPicker plans={vpsCards} /> : (
          <p className="text-center text-sm text-text-secondary-v4">VPS plans are temporarily unavailable. Contact sales for current pricing.</p>
        )}
      </VhSection>

      <VhSection id="cloud">
        <VhHeading
          eyebrow="Platform"
          title="Cloud services"
          body={`Storage, data, compute, networking, and AI services managed from your portal. ${CATALOG_TAX_CARD_NOTE}.`}
          action={{ href: '/vaulthost/cloud/', label: 'Explore all cloud services' }}
        />
        <ProductExplorer
          items={DESK_ROWS.map((desk) => {
            const plan = getPlan(desk.planId);
            return {
              group: DESK_GROUP[desk.planId] ?? 'Cloud',
              name: desk.name,
              body: desk.ships,
              href: desk.href,
              meta: plan?.name,
              price: plan && plan.price_monthly_paise > 0 ? `${paiseToRupees(plan.price_monthly_paise)}/mo` : 'Quote',
            };
          })}
        />
      </VhSection>

      <VhSection id="why" band>
        <VhHeading center eyebrow="Why VaultHost" title="Why teams buy VaultHost" body="Infrastructure built for Indian businesses, with engineers who help you run it." />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {REASONS.map(({ icon, title, body }) => <VhFeature key={title} icon={icon} title={title} body={body} />)}
        </div>
      </VhSection>

      <VhSection id="portal">
        <VhHeading eyebrow="Customer portal" title="Everything in your customer portal" body="Manage your services, cloud resources, billing, and support in one place." />
        <FeatureTabs
          tabs={PORTAL_DESKS.map((desk, index) => ({
            id: desk.href,
            label: desk.title,
            title: desk.title,
            body: desk.detail,
            points: PORTAL_POINTS[index] ?? [],
            link: { href: desk.href, label: `Open ${desk.title.toLowerCase()}` },
            console: `portal${desk.href.replace('/portal', '')}`,
            rows: PORTAL_ROWS[index] ?? [],
          }))}
        />
      </VhSection>

      <VhSection id="ordering" band>
        <VhHeading center eyebrow="Ordering" title="How ordering works" body="From choosing a plan to receiving your access details." />
        <VhSteps steps={CHECKOUT_STEPS.map((step) => ({ title: step.label, body: step.detail }))} />
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          <div className="vh-card p-7">
            <span className="vh-icon"><MapPin className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-5 text-xl font-semibold text-text-primary-v4">India locations</h3>
            <ul className="mt-4 space-y-3 text-sm">
              {GA_REGIONS.map((region) => (
                <li key={region.id} className="flex gap-3">
                  <span className="vh-pulse mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-400" aria-hidden />
                  <span><span className="font-medium text-text-primary-v4">{region.label}</span><span className="mt-0.5 block text-xs text-text-muted-v4">{region.description}</span></span>
                </li>
              ))}
            </ul>
            <Link href="/vaulthost/data-centers/" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-signal">Data centers <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
          </div>
          <div className="vh-card p-7">
            <span className="vh-icon"><Layers className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-5 text-xl font-semibold text-text-primary-v4">Controlled operations</h3>
            <p className="mt-3 text-sm leading-relaxed text-text-secondary-v4">
              Sensitive administrative actions go through our Action Gateway. Low-risk actions are audit-logged, medium-risk actions need admin approval, and critical actions need approval from two separate admins.
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
              {[['Tier 1', 'Audit-logged'], ['Tier 2', 'Admin approval'], ['Tier 3', 'Two approvals']].map(([tier, rule]) => (
                <div key={tier} className="rounded-xl border border-hairline bg-ink/60 p-3"><p className="font-semibold text-signal">{tier}</p><p className="mt-1 text-text-secondary-v4">{rule}</p></div>
              ))}
            </div>
          </div>
        </div>
      </VhSection>

      <VhSection>
        <VhHeading eyebrow="Offices" title="Offices you can reach" body="Visits are by appointment." action={{ href: '/vaulthost/status/', label: 'System status' }} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {OFFICES.map((office) => (
            <div key={office.id} className="vh-card space-y-1 p-5 text-sm">
              <div className="flex items-center justify-between gap-2"><span className="font-semibold text-text-primary-v4">{office.city}</span><span className="font-mono text-xs text-signal">{office.timezone}</span></div>
              <div className="text-xs text-text-secondary-v4">{office.region}, {office.country}</div>
              <div className="text-xs text-text-muted-v4">{office.focus}</div>
            </div>
          ))}
        </div>
      </VhSection>

      <div className="border-t border-hairline">
        <VhFaq faqs={FAQS}>
          <div className="vh-card mt-8 p-5">
            <h3 className="text-sm font-semibold text-text-primary-v4">Good to know</h3>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-text-secondary-v4">
              <li>Each product page lists what is included and how setup works.</li>
              <li>CDN and WAF are in beta, and cloud consoles show the current status of each service.</li>
              <li>Orders are non-refundable once placed. Contact sales if you need help choosing.</li>
              {UPTIME_CLAIM ? <li>{UPTIME_CLAIM.label} is {renderClaimValue('uptime_sla')} ({UPTIME_CLAIM.status}).</li> : null}
              {EDGE_CLAIM ? <li>{EDGE_CLAIM.label} is {renderClaimValue('edge_locations')} ({EDGE_CLAIM.status}).</li> : null}
            </ul>
          </div>
        </VhFaq>
      </div>

      <VhCta
        title="Start with VaultHost"
        body="Choose a plan, pay in INR plus GST, and manage your service from the customer portal."
        primary={{ href: '/vaulthost/pricing/', label: 'View pricing' }}
        secondary={{ href: '/portal/signup/', label: 'Create a portal account' }}
      >
        <p className="mt-8 text-sm text-white/70">Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}</p>
        <p className="mt-1 text-sm text-white/70">Sales: {CONTACT.email.sales} · <a href={CONTACT.whatsapp.url} className="underline hover:text-white">WhatsApp</a></p>
        <div className="mt-5 flex flex-wrap justify-center gap-5 text-sm font-medium">
          <Link href="/vaulthost/compare/" className="hover:underline">Compare plans</Link>
          <Link href="/vaulthost/services/" className="hover:underline">All services</Link>
          <Link href="/vaulthost/serverless/" className="hover:underline">Serverless</Link>
          <Link href="/contact/" className="hover:underline">Contact sales</Link>
        </div>
      </VhCta>
    </div>
  );
}

