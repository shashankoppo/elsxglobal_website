import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Code2,
  Download,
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

const PATH_STEPS = [
  'Download the TypeScript pack from GET /api/downloads/sdk-typescript. Unzip it and install the local folder. The pack is not published on a public package registry.',
  'Sign in and work cloud desks in the portal. Those session routes confirm the user with getUser(). A copied browser cookie is not a published machine credential.',
  `For paid AI Gateway chat, checkout ai-gateway-starter or ai-gateway-pro, mint a ${AI_KEY_PREFIX} key on ${AI_PORTAL_PATH}, and wait until the desk probe is operational.`,
  'Authorized partners mint hashed reseller keys after staff authorize, then call /api/v1/reseller. Partner HTTP notes live at /docs/partner/.',
  'Read GET /api/openapi and /docs/api/ for the public path list. Secrets and live customer data stay off those notes.',
];

const HTTP_PATHS = [
  {
    title: 'GET /api/openapi',
    detail:
      'Publishes the OpenAPI catalog used by the TypeScript pack. Treat it as a path list. Leftover catalog prose is not a live playground with real keys.',
  },
  {
    title: 'POST /api/v1/ai/chat/completions',
    detail: `Account keys from the AI desk authenticate this path. Completions stay closed until the configured gateway probe succeeds. A second public AI hostname is not served.`,
  },
  {
    title: 'POST /api/v1/analytics/ingest',
    detail:
      'Send events with the site write key from /portal/analytics. A batch may hold up to 50 events. Query stays on a signed-in session. Empty counts mean no stored events.',
  },
  {
    title: 'GET and POST /api/v1/reseller',
    detail:
      'Hashed read, provision, or billing keys after staff authorize. POST mutations require Idempotency-Key. Orders use plan-registry list prices plus GST.',
  },
];

const FAQS = [
  {
    q: 'Is the TypeScript client on a public package registry?',
    a: 'No. Download GET /api/downloads/sdk-typescript, unzip the pack, and import from that folder. Go, Python, and Terraform kits are not published. /vaulthost/downloads/ currently lands on this page.',
  },
  {
    q: 'Can the SDK deploy a worldwide worker fleet?',
    a: 'No. The workers desk stores a name, planned route, and source for this account. Runtime is reported on the desk. Saving a script is inventory, not a live isolate deploy.',
  },
  {
    q: 'Do profile API keys unlock unattended cloud control?',
    a: 'Portal cloud desks confirm a signed-in user. Public hashed-key HTTP that this manual documents is AI Gateway chat, analytics ingest, and reseller calls after staff authorize. Do not treat a profile key row as a published unattended DNS, storage, or worker API.',
  },
  {
    q: 'Where do partner money mutations live?',
    a: 'Authorized partners follow /docs/partner/. Staff authorize first. POST /api/v1/reseller needs Idempotency-Key. Checkout stays on VaultHost at list prices.',
  },
];

export default function DeveloperDocsPage() {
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
        eyebrow="Developer notes"
        title={
          <>
            TypeScript client and HTTP notes.{' '}
            <span className="text-signal">Shipped limits only.</span>
          </>
        }
        description="This page documents the downloadable TypeScript pack, GET /api/openapi, signed-in cloud desks, AI Gateway keys after a live probe, analytics write keys, and reseller HTTP after staff authorize. Other language kits are not published."
      />

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="p-6 rounded-2xl bg-cyan-950/20 border border-cyan-500/30 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 shrink-0">
              <Code2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-cyan-200">Shipped rule</h2>
              <p className="text-xs text-cyan-300/80 leading-relaxed">
                Public developer notes stay on routes that exist. Session desks use getUser().
                Staff privilege comes from app_metadata. Secrets and internal hostnames stay off
                this page. Compliance wording is ISO 27001-aligned. Payments use PCI-DSS compliant
                payment processing via Razorpay.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Developer path before the first call
            </h2>
            <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
              {PATH_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              TypeScript pack
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              The first-party client is @vaulthost/sdk 0.2.0. Download the zip, keep baseUrl at
              https://www.elsxglobal.com unless you run a private origin, and never put a
              service-role key in a browser bundle. Domain helpers in the pack call this
              deployment. Cloud inventory still follows the signed-in desk limits on each product
              page.
            </p>
            <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`import { VaultHost } from '@vaulthost/sdk';

const vh = new VaultHost({
  apiKey: process.env.VAULTHOST_API_KEY,
  baseUrl: 'https://www.elsxglobal.com',
});

await vh.analytics.ingest(process.env.VAULTANALYTICS_WRITE_KEY!, [
  { event_name: 'pageview', path: '/', visitor_id: 'anon-1' },
]);`}
            </pre>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <PanelCard className="space-y-3">
                <Download className="w-6 h-6 text-signal" />
                <h3 className="text-base font-bold text-text-primary-v4">Download, then install</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  GET /api/downloads/sdk-typescript returns vaulthost-sdk-typescript.zip. The
                  archive includes compiled JS, types, source, INSTALL.md, and a quickstart.
                  GET /api/downloads/openapi returns the same catalog as GET /api/openapi.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <Terminal className="w-6 h-6 text-cyan-400" />
                <h3 className="text-base font-bold text-text-primary-v4">One published language</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  TypeScript is the published client. Other language kits are not shipped. The
                  knowledge-base quickstart is /vaulthost/kb/typescript-sdk-quickstart/.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <ShieldCheck className="w-6 h-6 text-amber-300" />
                <h3 className="text-base font-bold text-text-primary-v4">No live worker fleet</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  workers-starter inventory lives on /portal/cloud/workers/. Runtime status is
                  reported on that desk. This manual does not sell a worldwide isolate deploy from
                  the SDK.
                </p>
              </PanelCard>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Public HTTP notes with shipped limits
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              /docs/api/ lists public endpoints. This page names the hashed-key paths a developer
              can actually call, plus the catalog. Signed-in cloud desks stay on /api/cloud/* after
              getUser(). Default fulfillment is staff-managed until a node adapter is assigned.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {HTTP_PATHS.map((item) => (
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <PanelCard className="space-y-3">
                <KeyRound className="w-6 h-6 text-signal" />
                <h3 className="text-base font-bold text-text-primary-v4">Mint on the paid desk</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  Checkout ai-gateway-starter or ai-gateway-pro in INR plus GST. Open {AI_PORTAL_PATH}/.
                  Keys use the {AI_KEY_PREFIX} prefix. You may keep up to {MAX_AI_KEYS} keys. The
                  secret is shown once. Later lists show a prefix only.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <h3 className="text-base font-bold text-text-primary-v4">Completions wait for the probe</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  POST {AI_PUBLIC_CHAT_PATH} with the key. An unset or failed gateway probe keeps
                  completions closed. Session playground send stays on the desk. Assistant notes
                  live at /docs/ai-agent/.
                </p>
              </PanelCard>
            </div>
            <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`POST ${AI_PUBLIC_CHAT_PATH}
Authorization: Bearer <ai_gateway_key>
Content-Type: application/json

{ "messages": [{ "role": "user", "content": "Summarize this invoice policy." }] }`}
            </pre>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Reseller HTTP after staff authorize
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              Buying reseller-hosting-starter writes a paid service row. Staff still authorize an
              active reseller before keys can call /api/v1/reseller. Full partner notes, spend
              caps, and Idempotency-Key rules live at /docs/partner/. Apply at /partners/.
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
              <li>The TypeScript pack is downloadable from this origin. A public package registry publish is unpublished.</li>
              <li>Go, Python, and Terraform kits are unpublished.</li>
              <li>/docs/api/ is public HTTP notes with shipped limits. The page is not a live playground with real keys.</li>
              <li>Worker, CDN, WAF, pages, KV, tunnel, and queue desks are account inventory until an adapter reports runtime.</li>
              <li>AI completions need a paid plan, a minted key, and a successful gateway probe.</li>
              <li>Reseller keys work after staff authorize. Checkout stays on VaultHost.</li>
              <li>This page does not publish an external integration client, a scrape policy, or a delegated third-party login flow.</li>
              <li>Passwords, keys, and internal hostnames stay off this page.</li>
              <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
              <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
            </ul>
          </PanelCard>

          <div className="flex flex-wrap gap-4">
            <Link href="/docs/api/" className="inline-flex items-center gap-2 text-sm text-signal">
              API notes <ArrowRight className="h-4 w-4" />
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
