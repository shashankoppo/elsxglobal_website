import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  HeartPulse,
  KeyRound,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import {
  AI_KEY_PREFIX,
  AI_PORTAL_PATH,
  AI_PUBLIC_CHAT_PATH,
  MAX_AI_KEYS,
} from '@/lib/ai/gatewayDesk';

const SITE = CONTACT.website.main;

const PUBLIC_PATHS = [
  {
    title: 'GET /api/health',
    detail:
      'Unauthenticated liveness JSON. HTTP 200 when auth and database probes succeed. HTTP 503 when those probes fail. The body reports status, timestamp, and probe results. Internal hostnames stay off this note.',
  },
  {
    title: 'GET /api/status',
    detail:
      'Public status payload used by /vaulthost/status/. Figures come from live in-process probes. This note does not invent an uptime percentage.',
  },
  {
    title: 'GET /api/openapi',
    detail:
      'Publishes the OpenAPI catalog. Treat it as a path list. Leftover catalog prose is not a live playground with real keys. GET /api/downloads/openapi returns the same catalog as a download.',
  },
  {
    title: 'POST /api/v1/ai/chat/completions',
    detail: `Paid AI Gateway keys authenticate this path. Completions stay closed until the configured gateway probe succeeds. A second public AI hostname is not served.`,
  },
  {
    title: 'POST /api/v1/analytics/ingest',
    detail:
      'Send events with the site write key from /portal/analytics. Header X-VaultAnalytics-Key, or Authorization Bearer with the same write key. A batch may hold up to 50 events. Query stays on a signed-in session.',
  },
  {
    title: 'GET and POST /api/v1/reseller',
    detail:
      'Hashed read, provision, or billing keys after staff authorize. POST mutations require Idempotency-Key. Orders use plan-registry list prices plus GST. Full notes live at /docs/partner/.',
  },
];

const FAQS = [
  {
    q: 'Is this page a live playground with real keys?',
    a: 'No. This page is public HTTP notes. It lists shipped paths, auth limits, and placeholders. It does not mint keys, run requests, or print secrets.',
  },
  {
    q: 'What is the public origin?',
    a: `Call ${SITE}. Paths on this note are relative to that origin. A separate api hostname is not published.`,
  },
  {
    q: 'Do profile API keys unlock unattended cloud control?',
    a: 'Portal cloud desks confirm a signed-in user with getUser(). A hashed-key forwarder under /api/v1/ still lands on those session handlers. Do not treat a profile key row as a published unattended DNS, storage, or worker API.',
  },
  {
    q: 'Where do partner money mutations live?',
    a: 'Authorized partners follow /docs/partner/. Staff authorize first. POST /api/v1/reseller needs Idempotency-Key. Checkout stays on VaultHost at list prices.',
  },
];

export default function ApiDocsPage() {
  return (
    <div className="v4-page">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <Link
          href="/docs/"
          className="inline-flex items-center gap-2 text-xs font-mono text-text-muted-v4 hover:text-signal transition-colors mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Documentation Hub
        </Link>
      </div>

      <PageHeroV4
        eyebrow="Public HTTP notes"
        title={
          <>
            Shipped endpoints.{' '}
            <span className="text-signal">Auth limits included.</span>
          </>
        }
        description="This page lists public HTTP that exists on this origin: health and status probes, the OpenAPI catalog, AI Gateway chat after a live probe, analytics ingest, and reseller HTTP after staff authorize. It is not a live playground."
      />

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="p-6 rounded-2xl bg-cyan-950/20 border border-cyan-500/30 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-cyan-200">Shipped rule</h2>
              <p className="text-xs text-cyan-300/80 leading-relaxed">
                Public API notes stay on routes that exist. Session desks use getUser().
                Staff privilege comes from app_metadata. Secrets and internal hostnames stay off
                this page. Compliance wording is ISO 27001-aligned. Payments use PCI-DSS compliant
                payment processing via Razorpay.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Public origin and catalog
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              Use {SITE} as the origin. GET /api/openapi returns the catalog JSON. The TypeScript
              pack downloads from GET /api/downloads/sdk-typescript. Developer setup lives at
              /docs/developer/. This page does not publish a package-registry install or other
              language kits.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <PanelCard className="space-y-3">
                <HeartPulse className="w-6 h-6 text-signal" />
                <h3 className="text-base font-bold text-text-primary-v4">Health first</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  GET /api/health is the public liveness contract. GET /api/status feeds the
                  status page. Neither path is a customer console.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <Terminal className="w-6 h-6 text-cyan-400" />
                <h3 className="text-base font-bold text-text-primary-v4">Catalog, not a console</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  GET /api/openapi is a path list. Session cloud routes in that catalog still
                  confirm a signed-in user. Catalog prose is not a live request runner.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <KeyRound className="w-6 h-6 text-amber-300" />
                <h3 className="text-base font-bold text-text-primary-v4">Keys stay placeholders</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  Examples use angle-bracket placeholders. Mint real secrets on the signed-in
                  desk. Later lists show a prefix only.
                </p>
              </PanelCard>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Public HTTP notes with shipped limits
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {PUBLIC_PATHS.map((item) => (
                <PanelCard key={item.title} className="space-y-3">
                  <h3 className="text-base font-bold text-text-primary-v4 font-mono">{item.title}</h3>
                  <p className="text-xs text-text-secondary-v4 leading-relaxed">{item.detail}</p>
                </PanelCard>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              AI Gateway keys after the probe
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              Checkout ai-gateway-starter or ai-gateway-pro in INR plus GST. Open {AI_PORTAL_PATH}/.
              Keys use the {AI_KEY_PREFIX} prefix. You may keep up to {MAX_AI_KEYS} keys. The
              secret is shown once. POST {AI_PUBLIC_CHAT_PATH} with that key. An unset or failed
              gateway probe keeps completions closed. Session playground send stays on the desk.
            </p>
            <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`POST ${AI_PUBLIC_CHAT_PATH}
Authorization: Bearer <ai_gateway_key>
Content-Type: application/json

{ "messages": [{ "role": "user", "content": "Summarize this invoice policy." }] }`}
            </pre>
            <p className="text-xs text-text-secondary-v4 leading-relaxed">
              GET and POST /api/v1/agents use the same hashed account key. Assistant notes live
              at /docs/ai-agent/. A failed completion returns a sanitized error. This page does
              not invent a simulated answer.
            </p>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Analytics ingest with a site write key
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              After analytics-starter is paid, create a site on /portal/analytics/. Copy the write
              key shown once. POST JSON events to /api/v1/analytics/ingest. Empty query counts
              mean no stored events. GET /api/v1/analytics/query and site create stay on a
              signed-in session.
            </p>
            <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`POST /api/v1/analytics/ingest
X-VaultAnalytics-Key: <site_write_key>
Content-Type: application/json

{ "events": [{ "event_name": "pageview", "path": "/", "visitor_id": "anon-1" }] }`}
            </pre>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Reseller HTTP after staff authorize
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              Buying reseller-hosting-starter writes a paid service row. Staff still authorize an
              active reseller before keys can call /api/v1/reseller. GET returns this reseller’s
              snapshot. POST invite, link_customer, or order_create needs Idempotency-Key. Full
              partner notes, spend caps, and key kinds live at /docs/partner/. Apply at /partners/.
            </p>
            <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`GET /api/v1/reseller
Authorization: Bearer <reseller_api_key>

POST /api/v1/reseller
Authorization: Bearer <reseller_api_key>
Idempotency-Key: <unique_key_at_least_8_chars>
Content-Type: application/json

{ "action": "order_create", "plan_id": "<registry_plan_id>", "customer_email": "<linked_portal_email>" }`}
            </pre>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Session routes stay on the portal
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              /api/cloud/* desks confirm the user with getUser(). Action Gateway mutations stay
              on confirmation, step-up, or two-staff approval. Those paths are not a public
              machine API with a copied browser cookie. Default fulfillment is staff-managed
              until a node adapter is assigned.
            </p>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">Questions</h2>
            <div className="space-y-3">
              {FAQS.map((item) => (
                <PanelCard key={item.q} className="space-y-2">
                  <h3 className="text-sm font-bold text-text-primary-v4">{item.q}</h3>
                  <p className="text-xs text-text-secondary-v4 leading-relaxed">{item.a}</p>
                </PanelCard>
              ))}
            </div>
          </div>

          <PanelCard className="space-y-3">
            <h2 className="text-base font-bold text-text-primary-v4">Limits on this manual</h2>
            <ul className="space-y-2 text-xs text-text-secondary-v4">
              <li>This page lists shipped public HTTP. It does not run requests or mint keys.</li>
              <li>Examples use placeholders. Real secrets stay on the signed-in desk and are shown once.</li>
              <li>GET /api/openapi is a catalog. Leftover catalog prose is not a live playground.</li>
              <li>The TypeScript pack is downloadable from this origin. Other language kits are unpublished.</li>
              <li>AI completions need a paid plan, a minted key, and a successful gateway probe.</li>
              <li>Analytics ingest needs a site write key. Query stays on a signed-in session. A batch may hold up to 50 events.</li>
              <li>Reseller keys work after staff authorize. Checkout stays on VaultHost.</li>
              <li>Cloud desks confirm a signed-in user. A profile key is not a published unattended DNS, storage, or worker API.</li>
              <li>This page does not publish a public JSON-RPC tool server or a multi-language request generator.</li>
              <li>Passwords, keys, and internal hostnames stay off this page.</li>
              <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
              <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
            </ul>
          </PanelCard>

          <div className="flex flex-wrap gap-4">
            <Link href="/docs/developer/" className="inline-flex items-center gap-2 text-sm text-signal">
              Developer notes <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/docs/partner/" className="inline-flex items-center gap-2 text-sm text-signal">
              Partner HTTP notes <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/docs/ai-agent/" className="inline-flex items-center gap-2 text-sm text-signal">
              Assistant and AI Gateway notes <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/typescript-sdk-quickstart/" className="inline-flex items-center gap-2 text-sm text-signal">
              TypeScript quickstart <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/manuals/" className="inline-flex items-center gap-2 text-sm text-signal">
              Manuals <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
              Contact <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <p className="text-sm text-text-muted-v4">
            Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
            {CONTACT.phone.secondary}
          </p>
        </div>
      </section>
    </div>
  );
}
