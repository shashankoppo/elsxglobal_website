// Prices come from the plan registry. Storage and database region names are inventory labels.
import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import {
  ArrowRight,
  Boxes,
  Brain,
  Check,
  ChevronDown,
  Cloud,
  Database,
  FileCode2,
  Globe,
  HardDrive,
  Headphones,
  IndianRupee,
  KeyRound,
  Layers,
  Layout,
  Network,
  Shield,
  ShieldCheck,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import { CATALOG_TAX_CARD_NOTE, CATALOG_TAX_STAT_LABEL } from '@/lib/billing/catalogTaxPresentation';
import { MAX_AI_KEYS } from '@/lib/ai/gatewayDesk';
import { MAX_CACHE_TTL, MAX_POLICY_ROWS as MAX_CDN_POLICIES, MIN_CACHE_TTL } from '@/lib/cdn/inventory';
import { MAX_WORKLOAD_ROWS } from '@/lib/containers/inventory';
import { DNS_RECORD_TYPES } from '@/lib/dns/records';
import { MAX_KEY_LENGTH, MAX_VALUE_BYTES } from '@/lib/kv/keys';
import { DATABASE_ENGINES } from '@/lib/managed-db/inventory';
import { MAX_DEPLOYMENTS } from '@/lib/pages/inventory';
import { MAX_MAX_LENGTH } from '@/lib/queues/inventory';
import { MAX_OBJECT_BYTES } from '@/lib/storage/objectKeys';
import { MAX_SCRIPT_BYTES } from '@/lib/workers/inventory';
import { MAX_POLICY_ROWS as MAX_WAF_POLICIES } from '@/lib/waf/inventory';
import { USAGE_PERIOD_DAYS, USAGE_PRODUCT_CATALOG } from '@/lib/usage/explorer';
import { planFeatureLabels } from '@/lib/platform/plan-copy';
import { getActivePlans, paiseToRupees, type PlanCategory } from '@/lib/platform/plan-registry';

const UPTIME_CLAIM = getClaim('uptime_sla');
const EDGE_CLAIM = getClaim('edge_locations');
const MAX_OBJECT_MB = Math.round(MAX_OBJECT_BYTES / (1024 * 1024));
const SCRIPT_KB = Math.round(MAX_SCRIPT_BYTES / 1024);
const KV_VALUE_KB = Math.round(MAX_VALUE_BYTES / 1024);
const METERED_PRODUCTS = USAGE_PRODUCT_CATALOG.filter((entry) => entry.coverage === 'metered');

type Desk = { name: string; icon: LucideIcon; category: PlanCategory; landing: string; portal: string; summary: string; detail: string };

const GROUPS: Array<{ title: string; desks: Desk[] }> = [
  {
    title: 'Storage and data',
    desks: [
      { name: 'Object storage', icon: HardDrive, category: 'object_storage', landing: '/vaulthost/storage/', portal: '/portal/cloud/storage/', summary: 'Store files and application assets in buckets.', detail: `Objects up to ${MAX_OBJECT_MB} MB.` },
      { name: 'Managed databases', icon: Database, category: 'managed_db', landing: '/vaulthost/managed-databases/', portal: '/portal/cloud/database/', summary: 'Request and manage databases for your applications.', detail: `Engines: ${DATABASE_ENGINES.map((engine) => (engine === 'postgres' ? 'PostgreSQL' : 'MySQL')).join(', ')}. Connection details appear after setup.` },
      { name: 'KV store', icon: KeyRound, category: 'kv_store', landing: '/vaulthost/kv/', portal: '/portal/cloud/kv/', summary: 'Keep application configuration in key-value namespaces.', detail: `Keys up to ${MAX_KEY_LENGTH} characters, values up to ${KV_VALUE_KB} KB.` },
    ],
  },
  {
    title: 'Compute and apps',
    desks: [
      { name: 'Workers', icon: FileCode2, category: 'edge_compute', landing: '/vaulthost/workers/', portal: '/portal/cloud/workers/', summary: 'Create and manage lightweight worker scripts.', detail: `Scripts up to ${SCRIPT_KB} KB. Runtime status is shown in the portal.` },
      { name: 'Pages', icon: Layout, category: 'pages', landing: '/vaulthost/pages/', portal: '/portal/cloud/pages/', summary: 'Set up frontend projects from your Git repository.', detail: `Keeps up to ${MAX_DEPLOYMENTS} deployments per project.` },
      { name: 'Containers', icon: Boxes, category: 'containers', landing: '/vaulthost/containers/', portal: '/portal/cloud/containers/', summary: 'Organize container workloads in namespaces.', detail: `Up to ${MAX_WORKLOAD_ROWS} workloads. Controls activate when an orchestrator is connected.` },
      { name: 'Queues', icon: Layers, category: 'queues', landing: '/vaulthost/queues/', portal: '/portal/cloud/queues/', summary: 'Configure message queues for background work.', detail: `Queue length up to ${MAX_MAX_LENGTH.toLocaleString('en-IN')}. Messaging activates when a broker is connected.` },
    ],
  },
  {
    title: 'Networking and security',
    desks: [
      { name: 'DNS hosting', icon: Globe, category: 'dns', landing: '/vaulthost/dns/', portal: '/portal/cloud/dns/', summary: 'Manage DNS zones and records for your domains.', detail: `Record types: ${DNS_RECORD_TYPES.join(', ')}.` },
      { name: 'Tunnels', icon: Network, category: 'tunnels', landing: '/vaulthost/tunnel/', portal: '/portal/cloud/tunnels/', summary: 'Connect private services through a secure tunnel.', detail: 'Traffic flows once your connector is registered.' },
      { name: 'CDN', icon: Zap, category: 'cdn', landing: '/vaulthost/cdn/', portal: '/portal/cloud/cdn/', summary: 'Configure caching policies for your domains.', detail: `Beta. Up to ${MAX_CDN_POLICIES} policies with TTL from ${MIN_CACHE_TTL} to ${MAX_CACHE_TTL} seconds.` },
      { name: 'WAF', icon: ShieldCheck, category: 'waf', landing: '/vaulthost/waf/', portal: '/portal/cloud/waf/', summary: 'Define web application firewall policies.', detail: `Beta. Up to ${MAX_WAF_POLICIES} policies in detect or block mode.` },
    ],
  },
  {
    title: 'AI',
    desks: [
      { name: 'AI Gateway', icon: Brain, category: 'ai_services', landing: '/vaulthost/ai-gateway/', portal: '/portal/cloud/ai/', summary: 'Access AI models through managed API keys.', detail: `Up to ${MAX_AI_KEYS} API keys.` },
    ],
  },
];

const STEPS = [
  { label: 'Choose a service', detail: 'Pick the cloud service and plan you need.' },
  { label: 'Pay securely', detail: 'Indian buyers pay INR plus GST. Payments are processed by Razorpay.' },
  { label: 'Create resources', detail: 'Open the service in your portal and create your first resource.' },
  { label: 'Monitor', detail: 'Track service status and usage from your portal.' },
];

const FAQS = [
  { question: 'What cloud services can I use?', answer: 'Storage, databases, DNS, KV, Workers, Pages, Queues, Tunnels, Containers, CDN, WAF, and AI Gateway.' },
  { question: 'How do I know a service is running?', answer: 'Each service shows its current status in the portal. Some runtime features become available once the underlying service is connected for your account.' },
  { question: 'Are CDN and WAF generally available?', answer: 'CDN and WAF are in beta. You can configure policies today, and live edge enforcement is still being rolled out.' },
  { question: 'How is usage billed?', answer: 'Usage is tracked in your portal and billed in INR when a usage invoice is issued.' },
  { question: 'How do I get help?', answer: `Contact sales at ${CONTACT.email.sales} or support at ${CONTACT.email.support} or ${CONTACT.phone.primary}.` },
];

export default function CloudContent() {
  const deskCount = GROUPS.reduce((sum, group) => sum + group.desks.length, 0);
  return (
    <div className="v4-page bg-ink min-h-screen pb-16">
      <PageHeroV4
        eyebrow="VaultHost Cloud"
        eyebrowIcon={Cloud}
        title={
          <>
            Cloud services for{' '}
            <span className="text-signal">your applications.</span>
          </>
        }
        description="Storage, databases, compute, networking, and AI services managed from one portal, with INR billing and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <a href="#desks" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium">
            Explore services <ArrowRight className="h-4 w-4" />
          </a>
          <Link href="/portal/cloud/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium">
            Open cloud console
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
          {[
            [String(deskCount), 'Cloud services'],
            ['INR', CATALOG_TAX_STAT_LABEL],
            ...(EDGE_CLAIM ? [[renderClaimValue('edge_locations'), `${EDGE_CLAIM.label} (${EDGE_CLAIM.status})`]] : []),
            ...(UPTIME_CLAIM ? [[renderClaimValue('uptime_sla'), `${UPTIME_CLAIM.label} (${UPTIME_CLAIM.status})`]] : []),
          ].map(([value, label]) => (
            <div key={label}>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{value}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">{label}</div>
            </div>
          ))}
        </div>
      </div>

      <div id="desks" className="scroll-mt-20 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h2 className="text-2xl font-semibold text-text-primary-v4 mb-5">{group.title}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {group.desks.map((desk) => {
                  const plans = getActivePlans(desk.category)
                    .filter((plan) => plan.price_monthly_paise > 0)
                    .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise);
                  const entry = plans[0];
                  const Icon = desk.icon;
                  return (
                    <PanelCard key={desk.category} className="v4-panel h-full flex flex-col p-6">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-signal/10"><Icon className="h-5 w-5 text-signal" aria-hidden /></span>
                        <h3 className="text-lg font-semibold text-text-primary-v4">{desk.name}</h3>
                        {entry?.maturity === 'beta' ? <span className="ml-auto rounded-full border border-amber-400/30 px-2 py-0.5 text-xs text-amber-300">Beta</span> : null}
                      </div>
                      <p className="mt-4 text-sm text-text-secondary-v4">{desk.summary}</p>
                      <p className="mt-2 text-xs text-text-muted-v4">{desk.detail}</p>
                      {entry ? (
                        <ul className="mt-4 flex-1 space-y-1.5">
                          {planFeatureLabels(entry.features.filter((feature) => !/ddos/i.test(feature))).slice(0, 3).map((feature) => (
                            <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                              <Check className="h-4 w-4 text-signal mt-0.5 shrink-0" aria-hidden />{feature}
                            </li>
                          ))}
                        </ul>
                      ) : <div className="flex-1" />}
                      <div className="mt-5 border-t border-hairline pt-4">
                        {entry ? <p className="text-sm text-text-secondary-v4">From <span className="text-lg font-semibold text-text-primary-v4">{paiseToRupees(entry.price_monthly_paise)}</span>/mo</p> : null}
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          {entry ? <Link href={`/vaulthost/checkout/?plan=${entry.id}&billing=monthly`} className="px-4 py-2 rounded-btn v4-btn-primary text-sm">Get started</Link> : null}
                          <Link href={desk.landing} className="text-sm text-signal">Learn more</Link>
                          <Link href={desk.portal} className="text-sm text-text-muted-v4 hover:text-text-primary-v4">Console</Link>
                        </div>
                      </div>
                    </PanelCard>
                  );
                })}
              </div>
            </section>
          ))}
          <p className="text-center text-xs text-text-muted-v4">{CATALOG_TAX_CARD_NOTE}.</p>
        </div>
      </div>

      <div className="py-12 sm:py-16 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid gap-5 md:grid-cols-3">
            {[
              { icon: Shield, title: 'Data sovereignty', body: 'India-first infrastructure with ISO 27001-aligned practices.' },
              { icon: IndianRupee, title: 'INR plus GST', body: 'Clear INR pricing with optional GSTIN for business invoices.' },
              { icon: Headphones, title: 'Local engineering support', body: `Reach us at ${CONTACT.email.support} or ${CONTACT.phone.primary}.` },
            ].map(({ icon: Icon, title, body }) => (
              <PanelCard key={title} className="v4-panel p-6">
                <Icon className="w-6 h-6 text-signal mb-3" />
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{title}</h3>
                <p className="text-sm text-text-secondary-v4">{body}</p>
              </PanelCard>
            ))}
          </div>
          <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-hairline p-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="font-semibold text-text-primary-v4">Usage and cost tracking</h3>
              <p className="mt-1 text-sm text-text-secondary-v4">
                Track {METERED_PRODUCTS.map((entry) => entry.label).join(', ')} over {USAGE_PERIOD_DAYS.join(', ')} days.
              </p>
            </div>
            <Link href="/portal/usage/" className="inline-flex items-center gap-2 text-sm text-signal shrink-0">Open usage and cost <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-semibold text-text-primary-v4 text-center mb-10">How to get started</h2>
          <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.label} className="rounded-2xl border border-hairline p-6">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-signal/15 text-sm font-semibold text-signal">{index + 1}</span>
                <h3 className="mt-4 font-semibold text-text-primary-v4">{step.label}</h3>
                <p className="mt-2 text-sm text-text-secondary-v4">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="py-12 border-t border-hairline">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <h2 className="text-3xl font-semibold text-text-primary-v4 text-center mb-8">Frequently asked questions</h2>
          <div className="space-y-3">
            {FAQS.map((faq) => (
              <details key={faq.question} className="group rounded-2xl border border-hairline">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-medium text-text-primary-v4">
                  {faq.question}<ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="px-5 pb-5 text-sm text-text-secondary-v4">{faq.answer}</p>
              </details>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/vaulthost/pricing/" className="px-6 py-3 rounded-btn v4-btn-primary text-sm">View pricing</Link>
            <Link href="/portal/signup/" className="px-6 py-3 rounded-btn v4-btn-secondary text-sm">Create an account</Link>
            <Link href="/vaulthost/serverless/" className="px-6 py-3 rounded-btn v4-btn-secondary text-sm">Serverless</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
