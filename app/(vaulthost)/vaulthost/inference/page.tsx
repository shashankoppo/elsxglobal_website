import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  Activity,
  ArrowRight,
  Key,
  MessageSquare,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { ProductPricingSection } from '@/components/hosting/ProductPricingSection';
import { CONTACT } from '@/lib/contact';
import {
  AI_KEY_PREFIX,
  AI_PORTAL_PATH,
  AI_PUBLIC_CHAT_PATH,
  AI_SESSION_API,
  MAX_AI_KEYS,
} from '@/lib/ai/gatewayDesk';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const STARTER = getPlan('ai-gateway-starter');
const PRO = getPlan('ai-gateway-pro');

const SAMPLE = `const res = await fetch('${CONTACT.website.main}${AI_PUBLIC_CHAT_PATH}', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ${AI_KEY_PREFIX}…',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    model: '<id returned by the live desk probe>',
    messages: [{ role: 'user', content: 'Summarize this ticket in one sentence.' }],
  }),
});`;

const ADAPTER_STATES = [
  {
    title: 'Unconfigured',
    detail:
      'The optional gateway URL and key are unset. Completions stay closed. The desk does not simulate a model answer or a cache hit.',
  },
  {
    title: 'Unreachable',
    detail:
      'A gateway URL is set, but the health probe failed. Completions stay closed. This is a live probe result, not a provider status page.',
  },
  {
    title: 'Rejected',
    detail:
      'The gateway answered, but /models did not succeed with the operator credentials. Completions stay closed until that probe passes.',
  },
  {
    title: 'Operational',
    detail:
      'The probe listed model ids from the configured gateway. The desk shows those ids. An empty list stays empty. This is not a published multi-provider catalog.',
  },
];

export default function InferencePage() {
  return (
    <div className="v4-page">
      <PageHeroV4
        eyebrow="VaultAI completions"
        title={
          <>
            Chat completions after a live probe.{' '}
            <span className="text-signal">Sold as the AI Gateway desk.</span>
          </>
        }
        description="This landing describes the customer completion path that actually ships: paid AI Gateway plans, account keys on the signed-in desk, a live adapter probe, and POST on this deployment. A separate public inference hostname, a counted GPU fleet, per-model token SLAs, and edge PoP inference are not published."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href={`${AI_PORTAL_PATH}/`}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open the AI desk <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/vaulthost/ai-gateway/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            AI Gateway landing
          </Link>
        </div>
      </PageHeroV4>

      <section className="py-8 sm:py-12 border-b border-hairline bg-ink-surface-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{MAX_AI_KEYS}</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">AI keys per account</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Once</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Secret shown at create</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Probe</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Runtime is live or closed</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">This app</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Chat path on this deployment</div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12">
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
                What inference means on VaultHost today
              </h2>
              <p className="text-text-secondary-v4 text-base sm:text-lg max-w-3xl mx-auto">
                There is no plan-registry SKU named inference-starter, inference-pro, or inference-business.
                Checkout sells the AI Gateway desk. Completions still need an operator-configured gateway
                that answers the health probe. LiteLLM is optional and is not part of the default stack.
              </p>
            </div>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <PanelCard className="h-full bg-ink p-6">
              <Key className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Account keys</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">
                Mint keys on the signed-in desk after a paid AI Gateway entitlement. Secrets use the{' '}
                {AI_KEY_PREFIX} prefix and are shown once. Later lists show only a prefix. You may keep up
                to {MAX_AI_KEYS} active keys. Key create and revoke go through the action gateway.
              </p>
            </PanelCard>
            <PanelCard className="h-full bg-ink p-6">
              <Activity className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Live adapter probe</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">
                The desk reports unconfigured, unreachable, rejected, or operational from a live probe.
                Model ids appear only after that probe succeeds. Failed routes do not invent answers.
              </p>
            </PanelCard>
            <PanelCard className="h-full bg-ink p-6">
              <ShieldCheck className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Usage records</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed">
                Successful playground chats write ai_tokens usage records when the meter accepts the row.
                Spend is summed from those records. A cache-hit rate, a token SLA, and a per-model rate card
                are not published on this page.
              </p>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
              Two different AI surfaces
            </h2>
            <p className="text-text-secondary-v4 text-base sm:text-lg max-w-3xl mb-10">
              The website assistant and the customer completion product share an optional gateway.
              They are not the same SKU, and neither one is a public serverless GPU API.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PanelCard className="p-6">
              <MessageSquare className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Website and portal assistant</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed mb-4">
                Site chat posts to the assistant routes on this app. That plane answers product questions
                and portal tasks. It is not sold as customer inference, and this landing does not treat
                assistant uptime as a completion SLA.
              </p>
              <p className="text-sm text-text-muted-v4">
                If the assistant is offline, the product answer is to retry or contact support. That
                message is not a GPU-fleet status page.
              </p>
            </PanelCard>
            <PanelCard className="p-6">
              <Terminal className="w-8 h-8 text-signal mb-4" />
              <h3 className="text-xl font-semibold text-text-primary-v4 mb-3">Customer completion desk</h3>
              <p className="text-text-secondary-v4 text-sm leading-relaxed mb-4">
                Signed-in customers open {AI_PORTAL_PATH}. The session API is {AI_SESSION_API}. The
                playground stays closed until the probe is operational and at least one model id is
                listed. API-key callers POST {AI_PUBLIC_CHAT_PATH} on this deployment.
              </p>
              <Link href={`${AI_PORTAL_PATH}/`} className="inline-flex items-center gap-2 text-sm text-signal">
                Sign in to the AI desk <ArrowRight className="h-4 w-4" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">
              Adapter status you will actually see
            </h2>
            <p className="text-text-secondary-v4 text-base sm:text-lg max-w-3xl mb-10">
              Operators set the gateway URL and key in provisioning, or through environment on that
              optional sidecar. Until the probe succeeds, keys can still be managed, but completions
              stay closed.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {ADAPTER_STATES.map((state) => (
              <PanelCard key={state.title} className="h-full bg-ink p-6">
                <h3 className="text-lg font-semibold text-text-primary-v4 mb-2">{state.title}</h3>
                <p className="text-text-secondary-v4 text-sm leading-relaxed">{state.detail}</p>
              </PanelCard>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24 bg-ink-surface-2 border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
              How to send a completion
            </h2>
            <ol className="space-y-4 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
              <li>
                Checkout {STARTER?.name ?? 'AI Gateway Starter'}
                {STARTER ? ` at ${paiseToRupees(STARTER.price_monthly_paise)}/mo` : ''} or{' '}
                {PRO?.name ?? 'AI Gateway Pro'}
                {PRO ? ` at ${paiseToRupees(PRO.price_monthly_paise)}/mo` : ''} in INR. Tax follows buyer country at checkout.
                Both SKUs are beta in the plan registry.
              </li>
              <li>Open the portal AI desk and mint a key. Store the secret immediately.</li>
              <li>
                Confirm the desk probe is operational and copy a model id from the live list. Do not
                assume a published catalog of chat, image, or speech models.
              </li>
              <li>
                Call <code className="text-signal bg-ink-surface px-1 rounded">{AI_PUBLIC_CHAT_PATH}</code>{' '}
                on this deployment with that key, or use the session playground. The public OpenAPI
                document is on{' '}
                <Link href="/docs/api/" className="text-signal">
                  /docs/api
                </Link>
                .
              </li>
            </ol>
            <p className="mt-6 text-sm text-text-muted-v4">
              Questions: {CONTACT.email.support} · {CONTACT.phone.primary}
            </p>
          </div>
          <div className="bg-[#0D1117] border border-hairline rounded-xl p-6 overflow-x-auto">
            <p className="text-xs uppercase tracking-wider text-text-muted-v4 mb-3">
              This deployment · API key · no second hostname
            </p>
            <pre className="text-sm font-mono text-gray-300 whitespace-pre-wrap">{SAMPLE}</pre>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">Limits</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PanelCard className="p-6">
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>No catalog of image, speech, embedding, or LoRA endpoints on this product.</li>
                <li>No batch job plane, custom-weight upload, or dedicated GPU queue.</li>
                <li>The chat route returns a completion payload. A published streaming token SLA is not claimed.</li>
                <li>Process-local concurrency and a circuit breaker sit in front of the optional gateway. That is not a global PoP count.</li>
              </ul>
            </PanelCard>
            <PanelCard className="p-6">
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>Playground send stays closed when the probe fails. The desk does not run a client-side simulator.</li>
                <li>Semantic cache purge is not a self-serve customer action.</li>
                <li>There is no published AI uptime percentage and no automatic failover SLA on this landing.</li>
                <li>
                  Next step after checkout is the signed-in desk, then a support ticket if the probe stays
                  closed. Contact {CONTACT.email.support}.
                </li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </section>

      <ProductPricingSection
        productId="ai-gateway"
        hideComparison
        title="AI Gateway plans in INR"
        subtitle="These registry SKUs sell the account AI desk. There is no separate inference plan. Completions still require a successful gateway probe. Tax follows buyer country at checkout."
      />
    </div>
  );
}
