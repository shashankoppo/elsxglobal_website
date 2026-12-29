// Prices come from the plan registry. Storage and database region names are inventory labels.
import Link from 'next/link';
import { VhButton, VhConsole, VhCta, VhFaq, VhFeature, VhHeading, VhHero, VhSection, VhStats, VhSteps, VhSubnav } from '@/components/vaulthost/kit';
import {
  Activity,
  ArrowRight,
  Boxes,
  Brain,
  Check,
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

const groupId = (title: string) => title.toLowerCase().replace(/[^a-z]+/g, '-');

function entryPlan(category: PlanCategory) {
  return getActivePlans(category)
    .filter((plan) => plan.price_monthly_paise > 0)
    .sort((a, b) => a.price_monthly_paise - b.price_monthly_paise)[0];
}

export default function CloudContent() {
  const deskCount = GROUPS.reduce((sum, group) => sum + group.desks.length, 0);
  return (
    <div className="v4-page bg-ink min-h-screen">
      <VhHero
        crumbs={[{ href: '/vaulthost/', label: 'VaultHost' }, { href: '/vaulthost/cloud/', label: 'Cloud' }]}
        eyebrow="VaultHost Cloud"
        icon={Cloud}
        title={<>Cloud services for <span className="text-signal">your applications.</span></>}
        description="Storage, databases, compute, networking, and AI services managed from one portal, with INR billing and local engineering support."
        actions={<><VhButton href="#desks">Explore services</VhButton><VhButton href="/portal/cloud/" secondary>Open cloud console</VhButton></>}
        aside={
          <VhConsole title="vaulthost / cloud">
            <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3">
              {GROUPS.flatMap((group) => group.desks).map((desk) => {
                const Icon = desk.icon;
                const entry = entryPlan(desk.category);
                return (
                  <Link key={desk.category} href={desk.landing} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 transition-colors hover:border-sky-400/60 hover:bg-sky-400/10">
                    <Icon className="h-4 w-4 text-sky-400" aria-hidden />
                    <p className="mt-2 truncate text-xs font-semibold text-white">{desk.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{entry ? `${paiseToRupees(entry.price_monthly_paise)}/mo` : 'Quote'}</p>
                  </Link>
                );
              })}
            </div>
          </VhConsole>
        }
      />

      <VhStats
        stats={[
          { value: String(deskCount), label: 'Cloud services' },
          { value: 'INR', label: CATALOG_TAX_STAT_LABEL },
          ...(EDGE_CLAIM ? [{ value: renderClaimValue('edge_locations'), label: `${EDGE_CLAIM.label} (${EDGE_CLAIM.status})` }] : []),
          ...(UPTIME_CLAIM ? [{ value: renderClaimValue('uptime_sla'), label: `${UPTIME_CLAIM.label} (${UPTIME_CLAIM.status})` }] : []),
        ]}
      />

      <VhSubnav
        label="Cloud"
        links={[...GROUPS.map((group) => ({ href: `#${groupId(group.title)}`, label: group.title })), { href: '#usage', label: 'Usage' }, { href: '#faq', label: 'FAQ' }]}
        cta={{ href: '/portal/cloud/', label: 'Open console' }}
      />

      <VhSection id="desks">
        <VhHeading eyebrow="Catalog" title="Pick the services your app needs" body={`${CATALOG_TAX_CARD_NOTE}.`} />
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-36 space-y-1">
              {GROUPS.map((group) => (
                <a key={group.title} href={`#${groupId(group.title)}`} className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-text-secondary-v4 hover:bg-signal/10 hover:text-signal">
                  {group.title}<span className="rounded-full bg-ink-surface-2 px-2 text-xs">{group.desks.length}</span>
                </a>
              ))}
            </div>
          </aside>
          <div className="space-y-14">
            {GROUPS.map((group) => (
              <section key={group.title} id={groupId(group.title)} className="scroll-mt-32">
                <h3 className="v4-display mb-5 text-2xl text-text-primary-v4">{group.title}</h3>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {group.desks.map((desk) => {
                    const entry = entryPlan(desk.category);
                    const Icon = desk.icon;
                    return (
                      <article key={desk.category} className="vh-card vh-card-hover flex h-full flex-col p-6">
                        <div className="flex items-center gap-3">
                          <span className="vh-icon"><Icon className="h-5 w-5" aria-hidden /></span>
                          <h4 className="text-lg font-semibold text-text-primary-v4">{desk.name}</h4>
                          {entry?.maturity === 'beta' ? <span className="ml-auto rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-xs text-amber-500">Beta</span> : null}
                        </div>
                        <p className="mt-4 text-sm text-text-secondary-v4">{desk.summary}</p>
                        <p className="mt-3 rounded-lg bg-ink/70 px-3 py-2 font-mono text-[11px] leading-relaxed text-text-muted-v4">{desk.detail}</p>
                        {entry ? (
                          <ul className="mt-4 flex-1 space-y-1.5">
                            {planFeatureLabels(entry.features.filter((feature) => !/ddos/i.test(feature))).slice(0, 3).map((feature) => (
                              <li key={feature} className="flex items-start gap-2 text-sm text-text-secondary-v4">
                                <Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden />{feature}
                              </li>
                            ))}
                          </ul>
                        ) : <div className="flex-1" />}
                        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-hairline pt-4">
                          {entry ? <p className="mr-auto text-sm text-text-secondary-v4"><span className="text-lg font-bold text-text-primary-v4">{paiseToRupees(entry.price_monthly_paise)}</span>/mo</p> : null}
                          <Link href={desk.landing} className="text-sm font-medium text-signal">Learn more</Link>
                          <Link href={desk.portal} className="text-sm text-text-muted-v4 hover:text-text-primary-v4">Console</Link>
                          {entry ? <Link href={`/vaulthost/checkout/?plan=${entry.id}&billing=monthly`} className="v4-btn-primary px-4 py-2 text-sm">Get started</Link> : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      </VhSection>

      <VhSection id="usage" band>
        <VhHeading eyebrow="Platform" title="One place to run and track your cloud" />
        <div className="grid gap-5 md:grid-cols-3">
          <VhFeature icon={Shield} title="Data sovereignty" body="India-first infrastructure with ISO 27001-aligned practices." />
          <VhFeature icon={IndianRupee} title="INR plus GST" body="Clear INR pricing with optional GSTIN for business invoices." />
          <VhFeature icon={Headphones} title="Local engineering support" body={`Reach us at ${CONTACT.email.support} or ${CONTACT.phone.primary}.`} />
        </div>
        <div className="vh-card vh-card-featured mt-6 grid items-center gap-8 p-7 lg:grid-cols-2">
          <div>
            <span className="vh-icon"><Activity className="h-5 w-5" aria-hidden /></span>
            <h3 className="mt-5 text-2xl font-semibold text-text-primary-v4">Usage and cost tracking</h3>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary-v4">
              Track {METERED_PRODUCTS.map((entry) => entry.label).join(', ')} over {USAGE_PERIOD_DAYS.join(', ')} days.
            </p>
            <Link href="/portal/usage/" className="v4-btn-primary mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm">Open usage and cost <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <VhConsole title="portal / usage">
            <div className="space-y-4 p-5">
              <div className="flex flex-wrap gap-2">{USAGE_PERIOD_DAYS.map((days) => <span key={days} className="rounded-md bg-white/10 px-2.5 py-1 font-mono text-xs text-slate-200">{days}d</span>)}</div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {METERED_PRODUCTS.map((entry) => <li key={entry.label} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-3 py-2 text-xs text-slate-200"><span className="h-1.5 w-1.5 rounded-full bg-sky-400" />{entry.label}</li>)}
              </ul>
            </div>
          </VhConsole>
        </div>
      </VhSection>

      <VhSection>
        <VhHeading center eyebrow="Getting started" title="How to get started" />
        <VhSteps steps={STEPS.map((step) => ({ title: step.label, body: step.detail }))} />
      </VhSection>

      <div className="border-t border-hairline"><VhFaq faqs={FAQS} /></div>

      <VhCta
        title="Build on VaultHost Cloud"
        body="Choose a service and manage it from your customer portal."
        primary={{ href: '/vaulthost/pricing/', label: 'View pricing' }}
        secondary={{ href: '/portal/signup/', label: 'Create an account' }}
      >
        <Link href="/vaulthost/serverless/" className="mt-6 inline-block text-sm font-medium underline">Explore serverless</Link>
      </VhCta>
    </div>
  );
}

