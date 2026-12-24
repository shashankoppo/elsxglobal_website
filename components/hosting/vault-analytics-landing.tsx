import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Check,
  KeyRound,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { getActivePlans, getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const ANALYTICS_PLANS = getActivePlans('analytics')
  .slice()
  .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
const ANALYTICS_STARTER = getPlan('analytics-starter');
const UPTIME_CLAIM = getClaim('uptime_sla');

const SHIPPED_PATHS = [
  {
    title: 'One catalog SKU',
    detail:
      `The plan registry publishes analytics-starter only. Checkout rejects ids that are not in the registry. This landing reads monthly and annual prices from that row. ${CATALOG_TAX_NOTE}`,
  },
  {
    title: 'Site registry and a write key shown once',
    detail:
      'A signed-in customer opens /portal/analytics, names a site, and optionally stores a domain label. POST /api/v1/analytics/sites returns write_key once. Later lists show write_key_prefix only. The stored secret is a hash.',
  },
  {
    title: 'Ingest is an HTTP write with that key',
    detail:
      'POST /api/v1/analytics/ingest accepts X-VaultAnalytics-Key or a Bearer token. The body is one event or an events array. A batch may hold up to 50 events. This deployment does not ship a browser tracking script, and it does not collect samples on its own.',
  },
  {
    title: 'Query returns stored counts',
    detail:
      'GET /api/v1/analytics/query needs a session and a site_id UUID. since_hours defaults to 24 and is clamped from 1 to 720. The summary counts events, pageviews, distinct visitor_id values, and the top ten paths among up to 5,000 rows returned for that window.',
  },
  {
    title: 'Portal and admin desks',
    detail:
      'The portal desk shows event, pageview, and visitor counts for the selected site over 24 hours. The admin desk also lists top paths. Empty counts mean no events were stored. The desks do not paint sample traffic.',
  },
  {
    title: 'Adjacent surfaces stay separate',
    detail:
      '/vaulthost/status probes this website’s control plane. Portal metrics publish CPU, memory, disk, and network only when a hypervisor reports. The usage explorer stores billing meters. Those surfaces are not VaultAnalytics, and VaultAnalytics is not a substitute for them.',
  },
];

const INGEST_FACTS = [
  {
    title: 'Fields the collector stores',
    detail:
      'Each event can carry event_name, path, referrer, properties, visitor_id, session_id, and occurred_at. A missing event_name is stored as pageview. Path and referrer are truncated. Properties default to an empty object. Visitor and session ids are stored only when the caller sends them.',
  },
  {
    title: 'What a pageview count means',
    detail:
      'pageviews on the query summary is the number of stored rows whose event_name is pageview inside the window, among the 5,000-row read. It is not a sampled visit estimate and it is not a bounce rate.',
  },
  {
    title: 'What a visitor count means',
    detail:
      'uniqueVisitors is the count of distinct non-empty visitor_id values in those rows. If the caller omits visitor_id, that event does not increment the visitor count. The collector does not fingerprint browsers and does not hash client addresses.',
  },
  {
    title: 'Custom event names are stored as labels',
    detail:
      'Your application may send event names such as a signup or a checkout click. Those names increment eventCount. The query summary does not build a funnel, a journey map, or a conversion rate from them.',
  },
];

const QUERY_FACTS = [
  {
    title: 'Ownership on the query route',
    detail:
      'The query route verifies the session with getUser. Staff may read any site. Other accounts may read a site only when analytics_sites.user_id matches. A missing site returns not found. Another account’s site returns forbidden.',
  },
  {
    title: 'Window and row cap',
    detail:
      'The reader loads event_name, path, and visitor_id for rows at or after the since timestamp, then stops at 5,000 rows. A busier site can under-count in that window. This landing does not invent a completeness guarantee.',
  },
  {
    title: 'Top paths exist on the API and the admin desk',
    detail:
      'topPaths groups stored path values, treats a missing path as /, and returns the ten highest counts. The portal desk currently shows the three headline counts. The admin desk shows top paths. Neither desk draws a geographic map.',
  },
  {
    title: 'Stored fields the summary does not roll up',
    detail:
      'referrer, properties, and session_id are written when sent. The current summary does not break down referrers, devices, UTM campaigns, session duration, or property histograms. Those rolls are unpublished.',
  },
];

const NEIGHBOR_FACTS = [
  {
    title: 'Status is this website',
    detail:
      'Open /vaulthost/status. GET /api/status runs in-process probes on this deployment. Those rows describe the control plane of this website. They are not site traffic and they are not a visitor dashboard.',
  },
  {
    title: 'Metrics wait for a hypervisor sample',
    detail:
      'A hosting service desk requests GET /api/portal/metrics. CPU, memory, disk, and network appear only when the assigned adapter returns a live sample. Unpublished samples stay null.',
  },
  {
    title: 'Usage explorer stores billing meters',
    detail:
      'Signed-in customers open /portal/usage. The explorer reads stored usage_records for object storage, tunnels, and AI tokens. Analytics event rows are not usage meters. An empty meter is not painted as rupee-zero telemetry.',
  },
  {
    title: 'No real-user performance collector',
    detail:
      'This product does not collect LCP, FID, CLS, FCP, or TTFB from browsers. There is no real-user performance fleet and no vitals board. Performance figures stay unpublished until samples are stored.',
  },
];

const FAQS = [
  {
    question: 'Which analytics plan can I buy?',
    answer: ANALYTICS_STARTER
      ? `The plan registry publishes ${ANALYTICS_STARTER.id} (${ANALYTICS_STARTER.name}) at ${paiseToRupees(ANALYTICS_STARTER.price_monthly_paise)} per month, or ${paiseToRupees(ANALYTICS_STARTER.price_annual_paise)} per month billed annually. ${CATALOG_TAX_NOTE} Checkout rejects any other analytics id.`
      : 'The plan registry is the only price source. Checkout rejects analytics ids that are not published there.',
  },
  {
    question: 'Does buying the SKU install a script on my website?',
    answer:
      'No. Paying for analytics-starter entitles site create. Your application still POSTs events to /api/v1/analytics/ingest with the write key. This landing does not publish a drop-in snippet or an automatic pageview beacon.',
  },
  {
    question: 'When can I create a site?',
    answer:
      'After sign-in, POST /api/v1/analytics/sites. Staff may create without a purchase. Other accounts need a paid analytics-category order, or an existing hosting service row on the account. An unpaid visitor is sent to pricing.',
  },
  {
    question: 'Is the catalog site count a hard cap in the collector?',
    answer:
      'The registry row lists 5 analytics sites as a catalog label. Site create stores the name and mints a key. It does not currently refuse a sixth site in the analytics module. Treat the catalog figure as a label until the desk enforces it.',
  },
  {
    question: 'What do empty portal counts mean?',
    answer:
      'Zero events, pageviews, or visitors means the selected window has no matching stored rows. The desk does not invent traffic. Send events with the write key, then refresh the query.',
  },
  {
    question: 'Does this page ship funnels, geo maps, or real-user vitals?',
    answer:
      'No. The shipped query returns eventCount, pageviews, uniqueVisitors, and topPaths. Geographic breakdown, bounce rate, session duration, funnels, device mix, and real-user LCP, FID, CLS, FCP, and TTFB are unpublished.',
  },
  {
    question: 'Is VaultAnalytics the usage explorer or the status page?',
    answer:
      'No. /portal/usage stores billing meters. /vaulthost/status probes this website. /portal/service/ shows hypervisor telemetry when a sample exists. VaultAnalytics stores first-party product events for sites you create.',
  },
  {
    question: 'Where is the write key after create?',
    answer:
      'It is shown once in the create response and on the portal desk after a successful create. Later lists show a prefix only. Store the raw key in your application secrets. Ingest compares a hash. A lost key cannot be recovered from the list API.',
  },
  {
    question: 'Is there a published analytics SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish an ingest latency, a retention year, or a completeness SLA. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not an analytics-product guarantee.`
      : 'This landing does not publish an ingest latency, a retention year, or a completeness SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for analytics work that is not in the catalog?',
    answer: `Open Portal Support, or use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted retainer is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultAnalyticsLanding() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultAnalytics"
        eyebrowIcon="activity"
        title={
          <>
            First-party event ingest.{' '}
            <span className="text-signal">Counts only from rows you send.</span>
          </>
        }
        description={`VaultAnalytics stores product events for sites on your account. Buy analytics-starter from the plan registry, create a site, keep the write key shown once, and POST events to the ingest API. Query and the portal desk return stored counts. This landing does not ship a browser script, a real-user performance collector, or a business-intelligence suite. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/vaulthost/checkout/?plan=analytics-starter&billing=monthly"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Order analytics-starter <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/portal/login/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Sign in for the analytics desk
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">1 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">analytics-starter in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Once</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Write key shown at site create</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">24h</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Default query window on the desks</div>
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
                What ships for VaultAnalytics today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                The product is a site registry, a write-key ingest API, a session query,
                and two desks that read stored rows. Counts stay empty until events arrive.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <Receipt className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <KeyRound className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Activity className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <BarChart3 className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <Activity className="w-8 h-8 text-signal mb-4" /> : null}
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
              Ingest stores the fields your application sends
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              POST /api/v1/analytics/ingest with the write key. The collector hashes the
              key, writes rows to analytics_events, and returns the ingested count. It
              does not visit your pages and it does not invent visitor ids.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {INGEST_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="mt-10 max-w-3xl mx-auto">
            <p className="text-xs uppercase tracking-wider text-text-muted-v4 mb-3 text-center">
              Example ingest body
            </p>
            <pre className="overflow-x-auto rounded-2xl border border-hairline bg-ink p-4 text-xs text-text-secondary-v4">
{`POST /api/v1/analytics/ingest
X-VaultAnalytics-Key: <write_key shown once>

{
  "events": [
    {
      "event_name": "pageview",
      "path": "/",
      "visitor_id": "caller-supplied-id"
    }
  ]
}`}
            </pre>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Query reads stored rows for one owned site
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              GET /api/v1/analytics/query?site_id=&lt;uuid&gt;&amp;since_hours=24 while
              signed in. The JSON is a windowed summary of stored events. An empty
              window returns zeros, not sample dashboards.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {QUERY_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Status, metrics, and usage stay on their own desks
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Product events, control-plane probes, hypervisor samples, and billing
              meters answer different questions. This landing keeps those surfaces
              distinct so a visitor count is never read as server telemetry.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {NEIGHBOR_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link href="/vaulthost/status/" className="inline-flex items-center gap-2 text-sm text-signal">
              Platform status <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/monitoring/" className="inline-flex items-center gap-2 text-sm text-signal">
              Monitoring landing <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/portal/usage/" className="inline-flex items-center gap-2 text-sm text-signal">
              Usage explorer after sign-in <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Catalog price from the plan registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices come from the plan registry. {CATALOG_TAX_NOTE} The catalog
              site count is a label. Ingest and query still wait for events your
              application sends.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {ANALYTICS_PLANS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · first-party events
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-10">
                  <div>
                    <div className="text-3xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_monthly_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">{CATALOG_TAX_CARD_NOTE}</p>
                  </div>
                  <div>
                    <div className="text-xl font-semibold text-text-primary-v4">
                      {paiseToRupees(plan.price_annual_paise)}
                      <span className="text-sm font-normal text-text-muted-v4"> /mo billed annually</span>
                    </div>
                    <p className="text-xs text-text-muted-v4 mt-1">Annual cycle from the registry</p>
                  </div>
                </div>
                <ul className="mt-6 space-y-2">
                  <li className="flex items-start gap-2 text-sm text-text-secondary-v4">
                    <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                    <span>Catalog label: 5 analytics sites</span>
                  </li>
                  <li className="flex items-start gap-2 text-sm text-text-secondary-v4">
                    <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                    <span>First-party event ingest with a write key</span>
                  </li>
                  <li className="flex items-start gap-2 text-sm text-text-secondary-v4">
                    <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                    <span>Session query API for owned sites</span>
                  </li>
                  <li className="flex items-start gap-2 text-sm text-text-secondary-v4">
                    <Check className="h-4 w-4 text-signal mt-0.5 flex-shrink-0" />
                    <span>Portal and admin consoles for sites and counts</span>
                  </li>
                </ul>
                <p className="text-xs text-text-muted-v4 mt-4">
                  Buying this SKU does not attach a browser script, a RUM collector, or a
                  SQL dashboard. Site create still needs the paid entitlement path described
                  above.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=annual`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Order annual
                  </Link>
                </div>
              </PanelCard>
            ))}
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              How to start collecting events
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Use checkout for the registry SKU. Use the portal desk to mint a key.
              Use ingest from your application. Use query or the desk to read counts.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm analytics-starter is the published analytics plan id.</li>
                <li>Complete checkout in INR. {CATALOG_TAX_CARD_NOTE}.</li>
                <li>Open /portal/analytics, create a site, and store the write key shown once.</li>
                <li>POST events from your application to /api/v1/analytics/ingest.</li>
                <li>Read GET /api/v1/analytics/query or refresh the portal counts.</li>
                <li>Treat zeros as an empty window. Send visitor_id if you want a visitor count.</li>
              </ol>
              <Link
                href="/vaulthost/kb/vaultanalytics-first-party/"
                className="text-sm text-signal inline-flex items-center gap-1 mt-4"
              >
                Read the ingest guide <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <Activity className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">What this landing leaves unpublished</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                This page does not publish a pageview tariff, a retention year, a
                geographic coverage map, a script weight, or a real-user vitals score.
                Those figures are not collected. The portal desk does not fabricate a
                traffic chart.
              </p>
              <p className="text-sm text-text-muted-v4">
                If ingest or query fails, retry or contact {CONTACT.email.support}. That
                message is not a visitor report and not a server telemetry sample.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a web-analytics fleet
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

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-t border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Read analytics-starter on this page. Do not check out an id that is not in the registry.</li>
                  <li>Complete INR plus GST checkout.</li>
                  <li>Create a site on /portal/analytics and store the write key.</li>
                  <li>Send events from your application. The platform does not beacon your pages.</li>
                  <li>Read counts from the desk or the query API. Empty stays empty.</li>
                  <li>Keep {CONTACT.email.support} and the site id when you open a ticket.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/analytics/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Analytics desk <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/pricing/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Plan registry prices <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/vaultanalytics-first-party/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How VaultAnalytics actually ships <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Contact sales <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </ScrollReveal>
            <ScrollReveal delay={0.2}>
              <PanelCard className="v4-panel p-6">
                <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
                <ul className="space-y-3 text-sm text-text-secondary-v4">
                  <li>One analytics SKU is published. Extra analytics plan ids are not in the registry.</li>
                  <li>No browser tracking script or automatic pageview beacon is shipped.</li>
                  <li>No real-user LCP, FID, CLS, FCP, or TTFB collector is shipped.</li>
                  <li>No funnel, journey, bounce, geo, or device rollup is published.</li>
                  <li>No managed SQL business-intelligence suite is sold on this page.</li>
                  <li>The catalog site count is a label until the collector enforces it.</li>
                  <li>Query reads at most 5,000 rows in the requested window.</li>
                  <li>Usage explorer rows are billing meters. Analytics events are a separate store.</li>
                  <li>Status probes describe this website’s control plane. Hypervisor samples stay unpublished as null.</li>
                  <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                </ul>
              </PanelCard>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  );
}
