import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Cloud,
  Container,
  Database,
  GitMerge,
  Globe,
  HardDrive,
  Headphones,
  MessageSquare,
  Server,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { MAX_OBJECT_BYTES } from '@/lib/storage/objectKeys';

const PAGE_PATH = '/cloud';
const MAX_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));
const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');
const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const RETAINERS = getActivePlans('retainer');

const VPS_STANDARD = getPlan('vps-standard');
const SHARED_STARTER = getPlan('shared-starter');
const DB_STARTER = getPlan('db-starter');
const STORAGE_STARTER = getPlan('storage-starter');
const DNS_STARTER = getPlan('dns-starter');
const WAF_STARTER = getPlan('waf-starter');
const CDN_STARTER = getPlan('cdn-starter');
const CONTAINERS_STARTER = getPlan('containers-starter');

const CATALOG_ROWS = [
  VPS_STANDARD,
  SHARED_STARTER,
  DB_STARTER,
  STORAGE_STARTER,
  DNS_STARTER,
  WAF_STARTER,
  CDN_STARTER,
  CONTAINERS_STARTER,
].filter((plan): plan is NonNullable<typeof plan> => Boolean(plan));

const CHILD_CONVERSATIONS = [
  {
    icon: <Cloud className="w-6 h-6 text-signal" />,
    title: 'Cloud Migration',
    href: '/services/cloud-devops/migration/',
    description:
      'No migration SKU. Buy a destination host, wait for credentials, then move content yourself or scope staff hours.',
  },
  {
    icon: <Container className="w-6 h-6 text-signal" />,
    title: 'Kubernetes & Containers',
    href: '/services/cloud-devops/kubernetes/',
    description: 'Namespace inventory on VaultContainers. No live cluster fleet. Staff hours are retainers.',
  },
  {
    icon: <GitMerge className="w-6 h-6 text-signal" />,
    title: 'CI/CD Pipelines',
    href: '/vaulthost/ci-cd/',
    description:
      'No CI/CD catalog SKU. Pages stores git inventory. Live deploys wait for a paid server and staff credentials, or retainer hours.',
  },
  {
    icon: <ShieldCheck className="w-6 h-6 text-signal" />,
    title: 'Security desks',
    href: '/services/cloud-devops/cybersecurity/',
    description:
      'WAF policy inventory, session MFA, org IAM, and incident tickets. No 24/7 SOC SKU. Staff hours are retainers.',
  },
];

const SHIPPED_MAP = [
  {
    icon: Server,
    title: 'Hosting SKUs, then staff credentials',
    detail:
      'Shared, WordPress, VPS, and dedicated plans come from the plan registry. Checkout is INR plus GST with India GA ids pune, mumbai, and delhi. Default fulfillment is staff-managed until a node adapter is assigned. Login details appear on the portal service desk after they are recorded.',
    href: '/vaulthost/vps/',
    hrefLabel: 'VPS catalog',
  },
  {
    icon: Database,
    title: 'Managed-database inventory',
    detail:
      'Paid db-starter, db-pro, and db-enterprise store PostgreSQL 17 or MySQL 8 inventory on /portal/cloud/database. Host and connection fields appear only after a host is recorded. The query runner returns 501 until a PostgreSQL host and credentials are recorded. The desk does not return the password.',
    href: '/vaulthost/managed-databases/',
    hrefLabel: 'Managed databases',
  },
  {
    icon: HardDrive,
    title: `Storage on this deployment, ${MAX_MB} MB object cap`,
    detail: `Paid storage-starter, storage-pro, and storage-business create account buckets on /portal/cloud/storage. Portal uploads stop at ${MAX_MB} MB. Downloads stay authenticated attachments. Region names are inventory labels unless an object-store adapter is configured.`,
    href: '/vaulthost/storage/',
    hrefLabel: 'Object storage',
  },
  {
    icon: Globe,
    title: 'DNS inventory after registrar delegation',
    detail:
      'Paid dns-starter stores zones and records on /portal/cloud/dns. Public resolution still needs registrar nameserver delegation and a configured DNS backend. Stored rows are not anycast DNS and not a millisecond propagation SLA.',
    href: '/vaulthost/dns/',
    hrefLabel: 'VaultDNS',
  },
  {
    icon: ShieldCheck,
    title: 'WAF and CDN policy, adapter later',
    detail:
      'Paid waf-starter stores detect or block policy on /portal/cloud/waf. Paid cdn-starter and cdn-pro store one origin, optional domain, and cache TTL on /portal/cloud/cdn. Adapter status stays later. Hits, blocked counts, and cache-hit rates stay unpublished. A live global CDN or WAF push is not claimed.',
    href: '/vaulthost/edge/',
    hrefLabel: 'Edge inventory hub',
  },
  {
    icon: Container,
    title: 'Containers namespace inventory',
    detail:
      'Paid containers-starter and containers-pro store namespace and workload names on /portal/cloud/containers. GET /api/cloud/containers returns that inventory and orchestrator status. Replica counts, logs, CPU, and memory stay unpublished. A live cluster fleet is not claimed.',
    href: '/vaulthost/containers/',
    hrefLabel: 'VaultContainers',
  },
  {
    icon: Ticket,
    title: 'Support tickets with a service id',
    detail:
      'Signed-in customers open /portal/support with a service id after a host or desk exists. A ticket is a staff thread. A public contact lead is a conversation. Neither path is a 24/7 operations floor.',
    href: '/portal/support/',
    hrefLabel: 'Portal Support',
  },
  {
    icon: Headphones,
    title: 'Staff hours are retainers',
    detail:
      'Support and DevOps retainers publish monthly hours from the plan registry. Catalog bullets list monthly staff hours. A retainer response clock is not published. Buying a retainer does not staff a round-the-clock NOC and does not attach a live global edge fleet.',
    href: '/vaulthost/retainers/',
    hrefLabel: 'Retainers',
  },
];

const NOT_SHIPPED = [
  {
    title: 'No third-party cloud reseller catalog',
    detail:
      'This hub maps VaultHost SKUs and signed-in desks. It does not sell foreign hyperscaler accounts, a multi-cloud control plane, or a named provider architect engagement.',
  },
  {
    title: 'No invented SLA, NOC, or savings figure',
    detail: UPTIME_CLAIM
      ? `The claims registry records ${renderClaimValue('uptime_sla')} as a ${UPTIME_CLAIM.status} for core platform availability. This hub does not publish a higher SLA, a 24/7 NOC, or an average cost-savings percentage.`
      : 'This hub does not publish an invented SLA, a 24/7 NOC, or an average cost-savings percentage.',
  },
  {
    title: 'No live global CDN, WAF, Workers, Pages, or k3s fleet',
    detail: EDGE_CLAIM
      ? `Edge footprint in the claims registry is ${renderClaimValue('edge_locations')} (${EDGE_CLAIM.status}). CDN and WAF desks store policy. Workers runtime is a probe. Pages deploy requests stay queued. Container desks store namespace names.`
      : 'CDN and WAF desks store policy. A live global edge fleet is not claimed.',
  },
  {
    title: 'No facility certification claim',
    detail:
      'Compliance wording on this site is ISO 27001-aligned. Payments use PCI-DSS compliant payment processing via Razorpay. A facility certification is not claimed here.',
  },
];

const FAQS = [
  {
    question: 'What can I buy from this Cloud & DevOps hub?',
    answer:
      'Published VaultHost SKUs: hosting, managed-database inventory, storage, DNS inventory, WAF and CDN policy, container namespace inventory, and support or DevOps retainers. Checkout is INR plus GST. There is no migration SKU, no Kubernetes SKU, no CI/CD SKU, and no 24/7 SOC SKU.',
  },
  {
    question: 'Where do hosting credentials appear?',
    answer:
      'After INR plus GST checkout with an India GA location id, default fulfillment is staff-managed until a node adapter is assigned. Credentials appear on the portal service desk after they are recorded. An empty credential state means delivery is still pending.',
  },
  {
    question: 'Are the signed-in cloud desks a live global fleet?',
    answer:
      'No. Storage, databases, DNS, containers, CDN policy, and WAF policy are tenant-scoped inventory. Runtime adapters report on the desk. Stored policy is not a live global push.',
  },
  {
    question: 'How large can a storage object be?',
    answer: `Portal uploads stop at ${MAX_MB} MB. Bytes sit on this deployment’s file store unless an object-store adapter is configured. Downloads stay authenticated attachments for the signed-in account.`,
  },
  {
    question: 'How do I report an incident or ask for staff hours?',
    answer:
      'Open Portal Support with the service id after a host exists. Public questions go through the contact page. Support and DevOps retainers are staff hours. They are not a 24/7 NOC.',
  },
  {
    question: 'What do representative catalog plans cost?',
    answer: CATALOG_ROWS.length
      ? CATALOG_ROWS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') + `. ${CATALOG_TAX_CARD_NOTE}. Prices come from the plan registry.`
      : `Prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    question: 'Where are the child conversation landings?',
    answer:
      'Migration is /services/cloud-devops/migration. Kubernetes is /services/cloud-devops/kubernetes. Cybersecurity is /services/cloud-devops/cybersecurity. CI/CD honesty lives on /vaulthost/ci-cd. The signed-in inventory map is /vaulthost/cloud and /portal/cloud after login.',
  },
  {
    question: 'Does this hub promise a savings percentage against other clouds?',
    answer:
      'No. VaultHost is premium India-first hosting. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. A cost-savings percentage is not published here.',
  },
];

export default function CloudDevOpsPage() {
  return (
    <main className="v4-page bg-ink text-text-primary-v4 min-h-screen">
      <PageHeroV4
        eyebrow="Cloud & DevOps"
        title={
          <span className="v4-display">
            Hosting and inventory desks.{' '}
            <span className="text-signal">Staff credentials and retainers.</span>
          </span>
        }
        description="This ELSxGlobal hub maps what VaultHost actually ships: registry hosting SKUs with staff credential delivery, signed-in inventory for databases, storage, DNS, WAF and CDN policy, and containers, plus Portal Support tickets and quoted retainers. Lead reasons are data sovereignty, INR plus GST billing, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/pricing/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Pricing catalog <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/contact/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Ask sales about a desk <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </PageHeroV4>

      <section className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Host</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Registry SKU, staff credentials</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Inventory</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Signed-in cloud desks</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Ticket</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Support with a service id</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">INR</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{CATALOG_TAX_CARD_NOTE}</div>
            </div>
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">Child conversations on this hub</h2>
            <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
              Migration, Kubernetes, cybersecurity, and CI/CD bookmarks stay live. Each landing maps
              to shipped desks or a staff conversation.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {CHILD_CONVERSATIONS.map((service, i) => (
              <ScrollReveal key={service.title} delay={i * 100}>
                <PanelCard className="h-full p-8 border border-hairline flex items-start gap-5">
                  <div className="bg-ink-surface-2 p-3 rounded-lg shrink-0 border border-hairline">
                    {service.icon}
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold mb-2">{service.title}</h3>
                    <p className="text-text-secondary-v4">{service.description}</p>
                    <Link href={service.href} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                      Open landing <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </PanelCard>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface border-y border-hairline">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">What ships on this hub today</h2>
            <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
              Hosting after staff credentials. Inventory desks after checkout. Tickets after a
              service exists. Retainers when you want staff hours.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {SHIPPED_MAP.map((item, i) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.title} delay={i * 50}>
                  <PanelCard className="h-full p-6 border border-hairline">
                    <Icon className="w-8 h-8 text-signal mb-4" />
                    <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                    <p className="text-text-secondary-v4 text-sm">{item.detail}</p>
                    <Link href={item.href} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                      {item.hrefLabel} <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </PanelCard>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">India GA checkout and offices</h2>
            <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
              Self-serve hosting checkout uses India GA location ids. Published offices are registry
              records. Neither list is a counted global PoP fleet.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <PanelCard className="p-6 border border-hairline">
              <h3 className="text-xl font-medium mb-4">India GA checkout ids</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
            </PanelCard>
            <PanelCard className="p-6 border border-hairline">
              <h3 className="text-xl font-medium mb-4">Published offices</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                Checkout location ids are fulfillment labels for hosting SKUs.
              </p>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface border-y border-hairline">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">What this hub does not sell</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {NOT_SHIPPED.map((item) => (
              <PanelCard key={item.title} className="p-6 border border-hairline">
                <h3 className="text-lg font-medium mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-semibold mb-4">Representative catalog rows</h2>
            <p className="text-text-secondary-v4 max-w-2xl mx-auto text-lg">
              Prices are read from the plan registry. {CATALOG_TAX_CARD_NOTE}. These SKUs sell
              hosting or inventory. They are not a live global fleet.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {CATALOG_ROWS.map((plan) => (
              <PanelCard key={plan.id} className="p-5 border border-hairline">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id}
                </p>
                <h3 className="text-lg font-semibold mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-1">{plan.short_description}</p>
                <p className="text-xl font-semibold mt-3">
                  {paiseToRupees(plan.price_monthly_paise)}
                  <span className="text-sm font-normal text-text-muted-v4"> /mo · {CATALOG_TAX_CARD_NOTE}</span>
                </p>
                <Link
                  href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                  className="text-sm text-signal inline-flex items-center gap-1 mt-3"
                >
                  Order monthly <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </PanelCard>
            ))}
            {RETAINERS.map((plan) => (
              <PanelCard key={plan.id} className="p-5 border border-hairline">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id}
                </p>
                <h3 className="text-lg font-semibold mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-1">{plan.short_description}</p>
                <p className="text-xl font-semibold mt-3">
                  {paiseToRupees(plan.price_monthly_paise)}
                  <span className="text-sm font-normal text-text-muted-v4"> /mo · {CATALOG_TAX_CARD_NOTE}</span>
                </p>
                {plan.retainer_hours_monthly ? (
                  <p className="text-sm text-text-secondary-v4 mt-2">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <Link
                  href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                  className="text-sm text-signal inline-flex items-center gap-1 mt-3"
                >
                  Order monthly <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section bg-ink-surface border-y border-hairline">
        <div className="container mx-auto px-4 max-w-6xl">
          <h2 className="text-3xl font-semibold text-center mb-12">
            Questions before you treat this as a hyperscaler catalog
          </h2>
          <div className="grid md:grid-cols-2 gap-6">
            {FAQS.map((item) => (
              <PanelCard key={item.question} className="p-6 border border-hairline">
                <h3 className="text-lg font-medium mb-2">{item.question}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.answer}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="v4-section-sm border-t border-hairline">
        <div className="container mx-auto px-4 max-w-3xl">
          <h2 className="text-3xl font-bold mb-4 text-center">Next steps</h2>
          <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
            <li>Pick a published hosting or inventory SKU from the plan registry. Do not check out an id that is not listed.</li>
            <li>Pay INR plus GST. Wait for staff credentials on hosting SKUs.</li>
            <li>Sign in and open the matching portal desk. Read adapter status before you assume live runtime.</li>
            <li>Open Portal Support with the service id if a paid plan has an incident.</li>
            <li>Ask sales if you want staff hours scoped on a support or DevOps retainer.</li>
          </ol>
          <p className="mt-6 text-sm text-text-muted-v4 text-center">
            Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
            {CONTACT.phone.secondary}
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-6">
            <Link href="/vaulthost/cloud/" className="inline-flex items-center gap-2 text-sm text-signal">
              VaultHost cloud desks <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/cloud-hub-shipped-desks/" className="inline-flex items-center gap-2 text-sm text-signal">
              How this hub maps to shipped desks <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
              Contact sales <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <p className="text-xs text-text-muted-v4 mt-6 text-center">
            <MessageSquare className="inline h-3.5 w-3.5" /> This bookmark stays at {PAGE_PATH}. The
            shipped purchase path is a registry SKU, then a signed-in desk or staff credentials.
          </p>
        </div>
      </section>
    </main>
  );
}
