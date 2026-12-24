import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Globe,
  Headphones,
  Layers,
  Lock,
  Network,
  Shield,
  Zap,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { listGaDeployRegions } from '@/lib/international/deploy-regions';
import { listOffices } from '@/lib/locations/registry';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';

const CDN_STARTER = getPlan('cdn-starter');
const CDN_PRO = getPlan('cdn-pro');
const WAF_STARTER = getPlan('waf-starter');
const WORKERS_STARTER = getPlan('workers-starter');
const WORKERS_PRO = getPlan('workers-pro');
const WORKERS_BUSINESS = getPlan('workers-business');
const PAGES_PLAN = getPlan('pages-starter');
const DNS_PLAN = getPlan('dns-starter');
const KV_PLAN = getPlan('kv-starter');
const TUNNEL_STARTER = getPlan('tunnel-starter');
const TUNNEL_PRO = getPlan('tunnel-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const EDGE_CLAIM = getClaim('edge_locations');
const GA_REGIONS = listGaDeployRegions();
const OFFICES = listOffices();
const EDGE_PATH = '/vaulthost/edge';
const CHILD_PLANS = [
  CDN_STARTER,
  CDN_PRO,
  WAF_STARTER,
  WORKERS_STARTER,
  WORKERS_PRO,
  WORKERS_BUSINESS,
  PAGES_PLAN,
  DNS_PLAN,
  KV_PLAN,
  TUNNEL_STARTER,
  TUNNEL_PRO,
].filter((plan): plan is NonNullable<typeof plan> => Boolean(plan));
const RETAINERS = getActivePlans('retainer');

const CHILD_HUBS = [
  {
    href: '/vaulthost/cdn/',
    title: 'VaultCDN',
    desk: '/portal/cloud/cdn',
    api: '/api/cloud/cdn',
    detail:
      'Paid cdn-starter and cdn-pro store policy name, optional domain, origin URL, and cache TTL. The edge-cdn adapter stays later. Cache hit rates, a PoP map, and a live global CDN are unpublished. Checkout asks you to confirm beta scope.',
  },
  {
    href: '/vaulthost/waf/',
    title: 'VaultWAF',
    desk: '/portal/cloud/waf',
    api: '/api/cloud/waf',
    detail:
      'Paid waf-starter stores detect or block mode and owasp_core metadata. The edge-waf adapter stays later. Hits and blocked counts stay unpublished. Saving a policy does not attach live blocking.',
  },
  {
    href: '/vaulthost/workers/',
    title: 'VaultWorkers',
    desk: '/portal/cloud/workers',
    api: '/api/cloud/workers',
    detail:
      'Paid workers-starter, workers-pro, and workers-business store a worker name, planned route, and source. Runtime status is a probe on the desk. Saving a script is not a worldwide isolate deploy. Latency and cold-start time are unpublished.',
  },
  {
    href: '/vaulthost/pages/',
    title: 'VaultPages',
    desk: '/portal/cloud/pages',
    api: '/api/cloud/pages',
    detail:
      'Paid pages-starter stores a project name, git remote, branch, build notes, and optional hostname. A deploy request writes a queued row. Builder status is a probe. Creating a project does not publish a preview URL or a global Pages CDN.',
  },
  {
    href: '/vaulthost/dns/',
    title: 'VaultDNS',
    desk: '/portal/cloud/dns',
    api: '/api/cloud/dns',
    detail:
      'Paid dns-starter stores zones and records for the signed-in account. Public resolution depends on registrar nameserver delegation and a configured DNS backend. This is not anycast DNS.',
  },
  {
    href: '/vaulthost/kv/',
    title: 'VaultKV',
    desk: '/portal/cloud/kv',
    api: '/api/cloud/kv',
    detail:
      'Paid kv-starter stores account namespaces, keys, and optional TTL. Values live in platform inventory. This is not globally replicated edge KV and not a Workers binding product.',
  },
  {
    href: '/vaulthost/tunnel/',
    title: 'VaultTunnel',
    desk: '/portal/cloud/tunnels',
    api: '/api/cloud/tunnel',
    detail:
      'Paid tunnel-starter and tunnel-pro store named tunnels. The connector token is shown once and stored hashed. Traffic moves only after a connector registers with configured ingress.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No Edge catalog SKU',
    detail:
      'The plan registry has no edge category and no edge plan id. Free edge, tunnel, storage, and AI SKUs were retired. Checkout rejects ids that are not published. This landing does not invent an Edge pack or a rupee tariff for a global fabric.',
  },
  {
    title: 'No signed-in Edge desk',
    detail: `The cloud hub lists storage, managed databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and the AI Gateway. There is no ${EDGE_PATH} portal desk and no customer Edge API that fans those products out as one plane.`,
  },
  {
    title: 'Regional footprint, counted later',
    detail: EDGE_CLAIM
      ? `${EDGE_CLAIM.label} is ${EDGE_CLAIM.value} (${EDGE_CLAIM.status}). ${EDGE_CLAIM.description}`
      : 'A global PoP count is unpublished until a counted inventory exists.',
  },
  {
    title: 'Child desks are tenant inventory',
    detail:
      'CDN and WAF store policy until adapters report live. Workers and Pages report runtime or builder probes. DNS, KV, and tunnels store account records. Each desk is signed-in. Anonymous visitors cannot read or write those APIs.',
  },
  {
    title: 'India GA ids are hosting labels',
    detail:
      'Self-serve hosting checkout accepts pune, mumbai, and delhi. Those ids are fulfillment labels on a host order. They are not a counted edge PoP fleet and they do not appear as city pins on this hub.',
  },
  {
    title: 'Hands-on work is a retainer',
    detail:
      'If you want staff hours around cache policy, DNS, or a host origin, buy a support or DevOps retainer or ask sales. Catalog hours are engineering capacity. Buying a retainer does not attach a live global edge network.',
  },
];

const NOT_SHIPPED = [
  {
    title: 'No live global edge fabric',
    detail:
      'There is no published anycast network, no counted PoP inventory, no latency SLA, and no cache-hit percentage. A city list on another page is not a live fleet.',
  },
  {
    title: 'No unsupervised CDN, WAF, Workers, Pages, KV, or tunnel plane',
    detail:
      'Saving a CDN or WAF row does not push to a live edge adapter. Saving a worker or Pages project does not deploy a global runtime. KV is account inventory. A tunnel token does not open traffic until a connector registers.',
  },
  {
    title: 'No invented Edge pricing or free pack',
    detail:
      `Prices on this landing come from the plan registry in paise, shown as INR. ${CATALOG_TAX_NOTE} Retired free SKUs stay inactive. This hub does not sell a bundled Edge tariff.`,
  },
  {
    title: 'No hyperscaler undercut table',
    detail:
      'VaultHost is premium. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. This landing does not compare against foreign cloud list prices.',
  },
];

const FAQS = [
  {
    question: 'Is there an Edge SKU I can buy?',
    answer:
      'No. The plan registry has no edge category and no edge plan id. Buy the child SKU that matches the desk you need: CDN, WAF, Workers, Pages, DNS, KV, or tunnels. Checkout rejects unpublished ids.',
  },
  {
    question: 'Does this page sell a global edge network?',
    answer: EDGE_CLAIM
      ? `No. The claims registry records edge footprint as ${renderClaimValue('edge_locations')} (${EDGE_CLAIM.status}). A counted PoP fleet, anycast map, latency figure, and cache-hit rate are not published.`
      : 'No. A counted PoP fleet, anycast map, latency figure, and cache-hit rate are not published.',
  },
  {
    question: 'What can I actually open after checkout?',
    answer:
      'After a paid child SKU, sign in and open the matching portal desk. CDN and WAF store policy. Workers and Pages store inventory and report probes. DNS stores zones. KV stores keys. Tunnels store a hashed token and show the secret once.',
  },
  {
    question: 'Are Pune, Mumbai, and Delhi edge locations?',
    answer:
      'Those ids are India GA hosting checkout labels. Offices in the location registry are company records. Neither list is a published edge PoP map.',
  },
  {
    question: 'What do the adjacent plans cost?',
    answer: CHILD_PLANS.length
      ? CHILD_PLANS.map(
          (plan) =>
            `${plan.name} (${plan.id}) is ${paiseToRupees(plan.price_monthly_paise)} per month`
        ).join('. ') +
        `. ${CATALOG_TAX_NOTE} Those SKUs sell inventory desks. They are not an Edge fabric.`
      : `Child prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}. They are not an Edge SKU.`,
  },
  {
    question: 'How do I ask staff about edge-adjacent work?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. After a paid service exists, signed-in customers open Portal Support with the service id. A ticket is a conversation. It does not attach a live global edge adapter.`,
  },
  {
    question: 'Can staff attach a live edge network if I buy a retainer?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not attach a counted PoP fleet or a live edge adapter.`
      : 'Staff hours are a quoted retainer. They do not attach a live global edge network.',
  },
];

function PlanRow({
  plan,
  note,
}: {
  plan: NonNullable<ReturnType<typeof getPlan>>;
  note: string;
}) {
  return (
    <PanelCard className="v4-panel p-5">
      <p className="text-xs uppercase tracking-wider text-signal font-mono">
        plan id {plan.id} · {plan.maturity ?? 'ga'}
      </p>
      <h3 className="text-lg font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
      <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
      <p className="text-xl font-semibold text-text-primary-v4 mt-4">
        {paiseToRupees(plan.price_monthly_paise)}
        <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
      </p>
      <p className="text-xs text-text-muted-v4 mt-1">{CATALOG_TAX_CARD_NOTE}</p>
      <p className="text-xs text-text-muted-v4 mt-2">{note}</p>
      <Link
        href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
        className="inline-flex items-center gap-2 mt-4 text-sm text-signal"
      >
        Order monthly <ArrowRight className="h-4 w-4" />
      </Link>
    </PanelCard>
  );
}

export default function VaultEdgePage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultEdge"
        title={
          <>
            No Edge SKU.{' '}
            <span className="text-signal">Regional inventory desks, not a global fabric.</span>
          </>
        }
        description="VaultHost does not sell an Edge catalog product and does not publish a counted PoP fleet, anycast map, latency, or cache-hit rate. This hub points to the shipped child landings: CDN and WAF policy, Workers and Pages inventory with probes, DNS zones, account KV, and tunnels that show a hashed token once. India GA checkout ids are pune, mumbai, and delhi. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/cdn/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            CDN policy landing <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/pricing/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Plan registry
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Edge plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">
                {EDGE_CLAIM ? renderClaimValue('edge_locations') : 'Regional'}
              </div>
              <div className="text-xs sm:text-sm text-text-muted-v4">
                {EDGE_CLAIM ? `${EDGE_CLAIM.label} · ${EDGE_CLAIM.status}` : 'Edge footprint'}
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Desks</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Signed-in child inventory</div>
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
                What ships for Edge today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in Edge desk and no Edge SKU. This landing maps the child
                products that do exist, plus India GA hosting labels and quoted retainers.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Layers className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Network className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Globe className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <Shield className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Zap className="w-8 h-8 text-signal mb-4" /> : null}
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
              Child landings that already describe the shipped desks
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Open the dedicated landing for the product you need. Each path below is inventory
              or policy until an adapter reports otherwise.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {CHILD_HUBS.map((item) => (
              <PanelCard key={item.href} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
                <p className="text-xs text-text-muted-v4 mt-3 font-mono">
                  {item.desk} · {item.api}
                </p>
                <Link href={item.href} className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                  Open {item.title} <ArrowRight className="h-3.5 w-3.5" />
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
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no Edge plan id. Do not check out an Edge SKU that is not published.</li>
                <li>Pick the child SKU that matches the desk: CDN, WAF, Workers, Pages, DNS, KV, or tunnels.</li>
                <li>Checkout is INR plus GST. CDN and WAF SKUs are beta control-plane plans.</li>
                <li>Sign in and open the matching portal desk. Read adapter or probe status there.</li>
                <li>Treat stored policy, scripts, zones, keys, and tunnel rows as inventory until the desk says otherwise.</li>
                <li>Ask sales if you want staff hours scoped on a support or DevOps retainer.</li>
              </ol>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">India GA checkout and offices</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                {GA_REGIONS.map((region) => (
                  <li key={region.id}>
                    <span className="font-mono text-text-primary-v4">{region.id}</span> — {region.label}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mt-4">
                Published offices: {OFFICES.map((office) => office.city).join(', ')}. Those cities are
                office records. Checkout location ids are fulfillment labels. This landing does not
                claim an edge datacenter or a counted PoP fleet.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What this bookmark does not sell
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-12">
            {NOT_SHIPPED.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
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
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs sell
              child inventory desks or staff hours. They are not an Edge fabric.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {CHILD_PLANS.map((plan) => (
              <PlanRow
                key={plan.id}
                plan={plan}
                note="Child inventory or policy desk. Payment does not attach a live global edge network."
              />
            ))}
            {RETAINERS.map((plan) => (
              <PlanRow
                key={plan.id}
                plan={plan}
                note="Staff hours. They do not attach a counted PoP fleet or a live edge adapter."
              />
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as an Edge product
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
            <div>
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                Next steps
              </h2>
              <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                <li>Confirm there is no Edge SKU on this page.</li>
                <li>Open the child landing that matches the desk you need.</li>
                <li>Buy that child SKU from the plan registry and sign in.</li>
                <li>Read adapter, probe, or connector status on the portal desk.</li>
                <li>Keep {CONTACT.email.support} when you write to staff.</li>
              </ol>
              <p className="mt-6 text-sm text-text-muted-v4">
                Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                {CONTACT.phone.secondary}
              </p>
              <div className="flex flex-wrap gap-4 mt-6">
                <Link href="/vaulthost/cdn/" className="inline-flex items-center gap-2 text-sm text-signal">
                  CDN <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/waf/" className="inline-flex items-center gap-2 text-sm text-signal">
                  WAF <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/workers/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Workers <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/pages/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Pages <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/dns/" className="inline-flex items-center gap-2 text-sm text-signal">
                  DNS <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/kv/" className="inline-flex items-center gap-2 text-sm text-signal">
                  KV <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/tunnel/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Tunnels <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Retainers <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/kb/edge-no-global-sku/" className="inline-flex items-center gap-2 text-sm text-signal">
                  How Edge maps to child desks <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Contact sales <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>No Edge SKU, free Edge pack, or invented Edge tariff is published.</li>
                <li>No signed-in Edge desk and no customer Edge API.</li>
                <li>No counted PoP fleet, anycast map, latency figure, or cache-hit rate.</li>
                <li>CDN and WAF desks store policy until adapters are live.</li>
                <li>Workers and Pages report probes. They are not a global runtime fleet.</li>
                <li>KV is account inventory. It is not edge KV.</li>
                <li>Tunnel tokens are shown once and stored hashed. Ingress still needs a connector.</li>
                <li>India GA ids pune, mumbai, and delhi are hosting checkout labels, not PoPs.</li>
                <li>ISO 27001-aligned is the compliance phrase used here.</li>
                <li>PCI-DSS compliant payment processing via Razorpay is the payments phrase used at checkout.</li>
              </ul>
              <p className="text-xs text-text-muted-v4 mt-4">
                <Lock className="inline h-3.5 w-3.5" /> This bookmark stays at {EDGE_PATH}. Child
                SKUs are the purchase path.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>
    </div>
  );
}
