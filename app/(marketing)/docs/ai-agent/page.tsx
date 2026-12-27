'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Key,
  MessageSquare,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ActionGatewayVisualizer } from '@/components/vaulthost/interactive/ActionGatewayVisualizer';
import { CONTACT } from '@/lib/contact';
import {
  AI_KEY_PREFIX,
  AI_PORTAL_PATH,
  AI_PUBLIC_CHAT_PATH,
  AI_SESSION_API,
  MAX_AI_KEYS,
} from '@/lib/ai/gatewayDesk';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';

const STARTER = getPlan('ai-gateway-starter');
const PRO = getPlan('ai-gateway-pro');

const ASSISTANT_READS = [
  'Website chat can read contact details, public plan rows, product routes, and knowledge articles.',
  'Portal chat, after sign-in, can list this account’s services, orders, and invoices.',
  'Staff admin chat can inspect tickets, orders, leads, and desk paths. Admin privilege is read from app_metadata.',
];

const ASSISTANT_WRITES = [
  'A visitor may ask the website assistant to save a consultation lead after they share a name and work email.',
  'A signed-in customer may ask the portal assistant to open a support ticket.',
  'Those writes go through the Action Gateway as platform create_lead and create_ticket. Both are Tier 1 allowlisted auto-execute and audit-logged.',
];

const CANNOT = [
  'The website assistant cannot provision hosting, mint AI keys, or change DNS.',
  'The portal assistant cannot change billing, fulfill orders, restart a VPS, or approve its own mutations.',
  'Neither assistant can approve a Tier 2 step-up or a Tier 3 dual-control request.',
  'Default assistant autonomy is assist: knowledge, plans, contact, and the ticket or lead writes. Cloud MCP tools stay off until a higher autonomy mode is set by staff.',
  'There is no unsupervised ops fleet, no predictive scaler, and no agent that reboots production from a traffic forecast.',
];

const FAQS = [
  {
    q: 'Is the website assistant the same product as the AI Gateway?',
    a: 'No. Site chat answers product questions and can save a lead. After you sign in, portal chat can list your account rows and open a ticket. Customer keys, a live probe, usage records, and completions live on the signed-in AI desk. Assistant uptime is not an AI Gateway SLA.',
  },
  {
    q: 'How does a signed-in user use the desk?',
    a: `Sign in, open ${AI_PORTAL_PATH}, and mint a key if the account holds a paid ai_services plan. The secret is shown once. Completions stay closed until the configured gateway probe is operational. Session playground send uses ${AI_SESSION_API}. API-key callers POST ${AI_PUBLIC_CHAT_PATH} on this deployment.`,
  },
  {
    q: 'Which AI SKUs can I buy?',
    a:
      STARTER && PRO
        ? `${STARTER.name} (${STARTER.id}) is ${paiseToRupees(STARTER.price_monthly_paise)} per month, or ${paiseToRupees(STARTER.price_annual_paise)} per month billed annually. ${PRO.name} (${PRO.id}) is ${paiseToRupees(PRO.price_monthly_paise)} per month, or ${paiseToRupees(PRO.price_annual_paise)} per month billed annually. ${CATALOG_TAX_CARD_NOTE}. Both SKUs are beta.`
        : `AI Gateway prices come from the plan registry. ${CATALOG_TAX_CARD_NOTE}.`,
  },
  {
    q: 'Can an agent mutate infrastructure without a human?',
    a: 'No. Dual-control is the product. Ticket, lead, and memory writes are the Tier 1 allowlist. DNS create_record stays confirmation-gated on the DNS desk. Medium-risk mutations need a step-up or staff approval. Critical deletes need two distinct staff approvals.',
  },
  {
    q: 'Does POST /api/action-gateway/mcp deploy workers or drop databases?',
    a: 'A verified session or staff secret is required for tools/list and tools/call. Mutations still enter the Action Gateway. Unregistered handlers fail closed. Customer DNS, KV, and AI key writes stay on the portal desks. This manual does not publish an unsupervised MCP ops catalog.',
  },
];

export default function AiAgentDocsPage() {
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
        eyebrow="Assistant, AI Gateway, and dual-control"
        title={
          <>
            What the assistants can do, <span className="text-signal">and what they cannot</span>
          </>
        }
        description="The public chat widget, the signed-in portal assistant, and the paid AI Gateway desk are three different surfaces. Mutations stay on Action Gateway gates. There is no unsupervised autopilot."
      />

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="p-6 rounded-2xl bg-cyan-950/20 border border-cyan-500/30 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-cyan-200">Shipped rule</h2>
              <p className="text-xs text-cyan-300/80 leading-relaxed">
                Assistants answer from tools and knowledge. They do not generate raw SQL, run host commands, or
                change customer infrastructure on their own. Session checks use getUser(). Staff privilege comes
                from app_metadata. Compliance wording on this site is ISO 27001-aligned, not ISO 27001 Certified.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">Three surfaces, not one agent</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <PanelCard className="space-y-3">
                <MessageSquare className="w-6 h-6 text-signal" />
                <h3 className="text-base font-bold text-text-primary-v4">Website assistant</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  The chat button on public pages. It helps with plans, signup, checkout steps, and contact. It can
                  save a consultation lead after you consent. It cannot see another customer’s portal data.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <Ticket className="w-6 h-6 text-cyan-400" />
                <h3 className="text-base font-bold text-text-primary-v4">Portal assistant</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  After sign-in, portal chat can list your services, orders, and invoices, then open a support
                  ticket when you ask. Suggested prompts include “List my services” and “Open a support ticket”.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <Key className="w-6 h-6 text-amber-300" />
                <h3 className="text-base font-bold text-text-primary-v4">Customer AI Gateway</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  Paid desk at {AI_PORTAL_PATH}. Keys use the {AI_KEY_PREFIX} prefix. You may keep up to {MAX_AI_KEYS}{' '}
                  keys. Completions need a successful probe. This desk is not the website assistant.
                </p>
              </PanelCard>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">How a visitor uses the website assistant</h2>
            <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
              <li>Open any public page that is not /portal or /admin. Use the chat button in the corner.</li>
              <li>Ask about plans, signup, or checkout. The assistant reads public plan rows from the registry.</li>
              <li>If you want a callback, share your name and work email. The lead write is allowlisted and audit-logged.</li>
              <li>
                For a human, use {CONTACT.email.support} or {CONTACT.phone.primary}. The assistant is not a ticket
                desk for anonymous visitors.
              </li>
            </ol>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">How a signed-in user actually uses the desk</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <PanelCard className="space-y-3">
                <h3 className="text-base font-bold text-text-primary-v4">Portal assistant</h3>
                <ol className="space-y-2 text-xs text-text-secondary-v4 list-decimal list-inside leading-relaxed">
                  <li>Sign in at /portal/login/. Open any portal page. The portal chat button is available there.</li>
                  <li>Ask it to list services, invoices, or orders. Empty lists stay empty.</li>
                  <li>Ask it to open a support ticket with a title and a message. The ticket write is Tier 1 allowlisted.</li>
                  <li>Cloud changes such as DNS records stay on /portal/cloud/dns/. The assistant cannot skip that desk.</li>
                </ol>
              </PanelCard>
              <PanelCard className="space-y-3">
                <h3 className="text-base font-bold text-text-primary-v4">AI Gateway desk</h3>
                <ol className="space-y-2 text-xs text-text-secondary-v4 list-decimal list-inside leading-relaxed">
                  <li>
                    Checkout {STARTER?.id ?? 'ai-gateway-starter'} or {PRO?.id ?? 'ai-gateway-pro'} in INR plus GST.
                  </li>
                  <li>Open {AI_PORTAL_PATH}/. Mint a key. Store the secret immediately. Later lists show only a prefix.</li>
                  <li>Wait until the desk reports the runtime as operational. An unset or failed probe keeps completions closed.</li>
                  <li>
                    Use the session playground on the desk, or POST {AI_PUBLIC_CHAT_PATH} with the key. A second public
                    AI hostname is not served.
                  </li>
                </ol>
              </PanelCard>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">What the assistants can read and write</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <PanelCard className="space-y-3">
                <h3 className="text-sm font-bold text-text-primary-v4">Reads</h3>
                <ul className="space-y-2 text-xs text-text-secondary-v4 leading-relaxed">
                  {ASSISTANT_READS.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </PanelCard>
              <PanelCard className="space-y-3">
                <h3 className="text-sm font-bold text-text-primary-v4">Writes the assistants may perform</h3>
                <ul className="space-y-2 text-xs text-text-secondary-v4 leading-relaxed">
                  {ASSISTANT_WRITES.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </PanelCard>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">Action Gateway dual-control</h2>
            <p className="text-xs text-text-secondary-v4 leading-relaxed">
              Cloud desks and assistant writes that reach the Action Gateway are classified, audited, and gated.
              AGENTS.md describes three dual-control tiers: Tier 1 low risk is auto-approved and audit-logged; Tier
              2 medium risk needs admin approval; Tier 3 critical needs two separate admin approvals. Shipped
              handlers match that product rule with a few exact exceptions that this page names.
            </p>
            <div className="rounded-2xl bg-ink-surface border border-hairline overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-ink-surface-2 border-b border-hairline text-text-muted-v4 uppercase">
                  <tr>
                    <th className="px-4 py-3">Tier</th>
                    <th className="px-4 py-3">Shipped behavior</th>
                    <th className="px-4 py-3">Examples</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline text-text-secondary-v4">
                  <tr>
                    <td className="px-4 py-3 font-bold text-green-400">Tier 0</td>
                    <td className="px-4 py-3">Reads execute and are audit-logged. A read is not a capacity change.</td>
                    <td className="px-4 py-3">List services, list invoices, DNS get_records, billing queries.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-cyan-400">Tier 1</td>
                    <td className="px-4 py-3">
                      Allowlisted ticket, lead, and memory writes auto-execute and are audit-logged. Other Tier 1
                      writes return require_confirmation until the signed-in user confirms.
                    </td>
                    <td className="px-4 py-3">
                      create_ticket, create_lead, upsert_memory. DNS create_record stays confirmation-gated.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-amber-400">Tier 2</td>
                    <td className="px-4 py-3">
                      Medium-risk mutations wait for a step-up challenge. AGENTS.md treats this class as admin
                      approval. Assistants cannot complete the challenge.
                    </td>
                    <td className="px-4 py-3">Restart, scale, deploy, and similar service-modifying verbs.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-red-400">Tier 3</td>
                    <td className="px-4 py-3">
                      Destructive work is enqueued. Two distinct staff approvals are required. The same person
                      cannot be both signers.
                    </td>
                    <td className="px-4 py-3">Delete, destroy, terminate, deprovision.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <ActionGatewayVisualizer />

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">What agents cannot do unsupervised</h2>
            <ul className="space-y-2 text-sm text-text-secondary-v4">
              {CANNOT.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-signal mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">Authenticated MCP and intent routes</h2>
            <p className="text-xs text-text-secondary-v4 leading-relaxed">
              POST /api/action-gateway/intent and POST /api/action-gateway/mcp require a verified session, or a
              staff secret with a tenant header. Client-supplied actor roles are discarded. Approvals stay on
              /admin/approval-queue/. MCP initialize and ping do not execute tools. tools/list and tools/call do.
              Many mutation verbs still fail closed when no handler is registered. Customer writes for DNS, KV,
              and AI keys stay on the portal HTTP desks.
            </p>
            <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`POST /api/action-gateway/mcp
Content-Type: application/json
Cookie: <verified session>

{"jsonrpc":"2.0","id":"1","method":"tools/list"}`}
            </pre>
            <p className="text-xs text-text-muted-v4">
              This example lists tools. It does not deploy a worker, purge DNS, or execute a production mutation.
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

          <div className="flex flex-wrap gap-4">
            <Link href="/vaulthost/ai-gateway/" className="inline-flex items-center gap-2 text-sm text-signal">
              AI Gateway landing <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href={`${AI_PORTAL_PATH}/`} className="inline-flex items-center gap-2 text-sm text-signal">
              Open the AI desk <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/ai-ops/" className="inline-flex items-center gap-2 text-sm text-signal">
              AI ops notes <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/portal/login/" className="inline-flex items-center gap-2 text-sm text-signal">
              Portal sign-in <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
              Contact <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <p className="text-sm text-text-muted-v4">
            Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}
          </p>
        </div>
      </section>
    </div>
  );
}
