import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Bot,
  Headphones,
  MessageSquare,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { getClaim, renderClaimValue } from '@/lib/claims';
import { CONTACT } from '@/lib/contact';
import {
  CATALOG_TAX_CARD_NOTE,
  CATALOG_TAX_NOTE,
  CATALOG_TAX_STAT_LABEL,
} from '@/lib/billing/catalogTaxPresentation';
import { listOffices } from '@/lib/locations/registry';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const SUPPORT_STARTER = getPlan('retainer-support-starter');
const SUPPORT_PRO = getPlan('retainer-support-pro');
const DEVOPS_PLAN = getPlan('retainer-devops');
const UPTIME_CLAIM = getClaim('uptime_sla');
const OFFICES = listOffices();
const RETAINERS = [SUPPORT_STARTER, SUPPORT_PRO, DEVOPS_PLAN].filter(
  (plan): plan is NonNullable<typeof plan> => Boolean(plan)
);

const TICKET_FACTS = [
  {
    title: 'Sign in, then open the support desk',
    detail:
      'GET and POST /api/portal/support require a signed-in session. Anonymous visitors cannot list or create tickets. The website assistant is not a ticket desk. After sign-in, /portal/support lists this account’s tickets and can open a new one.',
  },
  {
    title: 'A ticket needs a title and a message',
    detail:
      'The API rejects a title shorter than 3 characters and a message shorter than 8 characters. Priority is stored as low, medium, normal, high, critical, or urgent. Empty lists stay empty. The desk does not invent sample tickets.',
  },
  {
    title: 'Replies stay on the ticket thread',
    detail:
      'Opening a ticket loads /portal/support/{id}. Customer replies POST to /api/portal/support/{id}. Staff replies appear on the same thread. A closed ticket rejects new replies. Reopen happens when a customer reply is accepted on a resolved ticket.',
  },
  {
    title: 'CSAT waits for a resolved ticket',
    detail:
      'After a ticket is resolved, the customer can save a rating through /api/portal/support/csat. The rating is not available while the ticket is still open. First-response and resolved clocks appear on the ticket page when staff have recorded them.',
  },
];

const SHIPPED_PATHS = [
  {
    title: 'No VaultChat catalog SKU',
    detail:
      'The plan registry has no chat category and no VaultChat plan id. Checkout rejects ids that are not in the registry. This landing does not invent a seat price, a per-user tariff, or a free chat tier.',
  },
  {
    title: 'Portal support is the conversation desk',
    detail:
      'Signed-in customers open tickets, follow staff replies, and keep the thread on /portal/support. That desk is the shipped customer conversation path. It is ticketing with replies, not a team channel product and not a live messaging fleet.',
  },
  {
    title: 'Website assistant on public pages',
    detail:
      'Public pages show a chat button except on /portal and /admin. It reads contact details, public plan rows, product routes, and knowledge articles. A visitor may ask it to save a consultation lead after sharing a name and work email. It cannot see another customer’s portal data.',
  },
  {
    title: 'Portal assistant after sign-in',
    detail:
      'After sign-in, portal chat can list this account’s services, orders, and invoices. A customer may ask it to open a support ticket. That write goes through the Action Gateway as platform create_ticket. The write is Tier 1 allowlisted, auto-executed, and audit-logged.',
  },
  {
    title: 'AI Gateway is a different desk',
    detail:
      'Paid AI Gateway plans sell account keys, a live probe, and a session playground. Completions stay closed until that probe succeeds. That desk is not VaultChat, not the website assistant, and not the support ticket thread.',
  },
  {
    title: 'No live team-chat fleet',
    detail:
      'There is no signed-in VaultChat desk on the portal cloud hub. A collaboration slot for deal-room messaging is listed as later and is not deployed. This landing does not publish channels, threads, video huddles, screen share, or a customer chat hostname.',
  },
];

const FAQS = [
  {
    question: 'Is there a VaultChat SKU I can buy?',
    answer:
      'No. The plan registry has no VaultChat category and no chat plan id. This landing does not sell seats, a team-chat tariff, or a messaging pack. The signed-in conversation path for customers is portal support.',
  },
  {
    question: 'How do I talk to staff about an account or a service?',
    answer:
      'Sign in and open /portal/support. Create a ticket with a title of at least 3 characters and a message of at least 8 characters. Staff replies land on the ticket thread. Include the service id when the question is about a paid service.',
  },
  {
    question: 'Can the website assistant open a ticket for a visitor?',
    answer: `No. Anonymous visitors can ask about plans, signup, checkout, and contact. They can save a consultation lead after sharing a name and work email. Ticket writes need a signed-in portal session. For a human, use ${CONTACT.email.support} or ${CONTACT.phone.primary}.`,
  },
  {
    question: 'What can the portal assistant do after I sign in?',
    answer:
      'It can list this account’s services, orders, and invoices, then open a support ticket when you ask. Ticket create is platform create_ticket: Tier 1 allowlisted, auto-executed, and audit-logged. It cannot change billing, fulfill orders, restart a server, or approve its own mutations.',
  },
  {
    question: 'Is the website assistant the same product as the AI Gateway?',
    answer:
      'No. Site chat answers product questions and can save a lead. Portal chat can list account rows and open a ticket. Customer keys, a live probe, usage records, and completions live on the signed-in AI desk. Assistant uptime is not an AI Gateway SLA. Read /docs/ai-agent for the three surfaces.',
  },
  {
    question: 'Does this landing include channels, video calls, or a team inbox?',
    answer:
      'No. There is no VaultChat desk, no channel list, no presence roster, and no video huddle on this platform. Ticket replies are sequential messages on a support thread. They are not a team messaging product.',
  },
  {
    question: 'Can staff run a chat workspace for us?',
    answer: DEVOPS_PLAN
      ? `${DEVOPS_PLAN.name} (${DEVOPS_PLAN.id}) is a monthly engineering retainer. Catalog bullets describe staff hours. Buying the retainer does not open a VaultChat desk, a channel host, or a live messaging fleet.`
      : 'Staff hours are a quoted retainer. They do not open a VaultChat desk.',
  },
  {
    question: 'How are support retainers billed?',
    answer: SUPPORT_STARTER
      ? `${SUPPORT_STARTER.name} (${SUPPORT_STARTER.id}) is ${paiseToRupees(SUPPORT_STARTER.price_monthly_paise)} per month. ${SUPPORT_PRO ? `${SUPPORT_PRO.name} (${SUPPORT_PRO.id}) is ${paiseToRupees(SUPPORT_PRO.price_monthly_paise)} per month.` : ''} ${CATALOG_TAX_NOTE} Those SKUs sell staff hours. They are not a chat product.`
      : `Support retainer prices come from the plan registry. ${CATALOG_TAX_NOTE} They are staff hours, not a chat SKU.`,
  },
  {
    question: 'Is there a published chat SLA on this page?',
    answer: UPTIME_CLAIM
      ? `This landing does not publish a chat uptime figure, a huddle clock, or a first-response guarantee as a marketed chat SLA. Internal ticket clocks exist for staff. ${UPTIME_CLAIM.label} in the claims registry is ${renderClaimValue('uptime_sla')} with status ${UPTIME_CLAIM.status}. That is a platform control-plane target, not a VaultChat guarantee.`
      : 'This landing does not publish a chat uptime figure or a first-response guarantee as a marketed chat SLA. Availability figures stay in the claims registry.',
  },
  {
    question: 'How do I ask for team chat that is not in the catalog?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function VaultChatPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="VaultChat"
        eyebrowIcon="server"
        title={
          <>
            No team-chat SKU.{' '}
            <span className="text-signal">Tickets and assistants are the shipped path.</span>
          </>
        }
        description={`VaultHost does not sell a VaultChat catalog product and does not run a live team messaging fleet. Signed-in customers open support tickets and follow replies. Public pages have a website assistant. After sign-in, the portal assistant can list account rows and open a ticket. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support. ${CATALOG_TAX_NOTE}`}
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/portal/support/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Open portal support <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/docs/ai-agent/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Read assistant docs
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">0 SKU</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">VaultChat plans in the registry</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Tickets</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Portal support with replies</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Assistants</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Website chat and portal chat</div>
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
                What ships for VaultChat today
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                There is no signed-in VaultChat desk, no chat SKU, and no published team-chat
                hostname. This landing maps the paths that do exist: portal tickets, the website
                assistant, the portal assistant, Action Gateway ticket writes, the AI Gateway as a
                separate desk, and quoted retainers.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SHIPPED_PATHS.map((item, index) => (
              <ScrollReveal key={item.title} delay={index * 0.05}>
                <PanelCard className="v4-panel h-full flex flex-col p-6">
                  {index === 0 ? <MessageSquare className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 1 ? <Ticket className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 2 ? <Bot className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 3 ? <ShieldCheck className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 4 ? <Headphones className="w-8 h-8 text-signal mb-4" /> : null}
                  {index === 5 ? <MessageSquare className="w-8 h-8 text-signal mb-4" /> : null}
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
              Portal support: the signed-in conversation desk
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              The customer desk is at /portal/support. The list and create API is /api/portal/support.
              Replies live on /api/portal/support/[id]. Both stay scoped to the signed-in
              account. There is no /portal VaultChat desk on the cloud hub.
            </p>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
            {TICKET_FACTS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6">
                <h3 className="text-lg font-medium text-text-primary-v4 mb-2">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Customer path</h3>
              <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
                <li>Confirm there is no VaultChat plan id. Do not check out a chat SKU that is not published.</li>
                <li>Create an account and sign in. Ticket APIs reject unsigned requests.</li>
                <li>Open /portal/support and create a ticket with a title and a message.</li>
                <li>Follow staff replies on the ticket page. A closed ticket rejects new replies.</li>
                <li>After resolve, save a rating if you want. CSAT is not available while the ticket is open.</li>
                <li>If you need staff hours beyond a ticket, ask sales about a support or DevOps retainer.</li>
              </ol>
              <Link href="/portal/support/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Open portal support <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-4">Assistants and dual-control</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed mb-4">
                The website assistant stays on public pages. The portal assistant stays on signed-in
                portal pages. Ticket and lead writes are Action Gateway Tier 1. Medium-risk mutations
                need a step-up or staff approval. Critical deletes need two distinct staff approvals.
                Neither assistant can approve a Tier 2 or Tier 3 request.
              </p>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Published offices:{' '}
                {OFFICES.map((office) => office.city).join(', ')}. Those cities are office records.
                This landing does not claim a facility tier or a chat datacenter.
              </p>
              <Link href="/docs/ai-agent/" className="text-sm text-signal inline-flex items-center gap-1 mt-4">
                Read assistant docs <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Related catalog rows from the registry
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-12">
              Prices are read from the plan registry. {CATALOG_TAX_NOTE} These SKUs are not a
              VaultChat product. They are the paid staff-hour paths adjacent to tickets and
              account support.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {RETAINERS.map((plan) => (
              <PanelCard key={plan.id} className="v4-panel p-6 sm:p-8">
                <p className="text-xs uppercase tracking-wider text-signal font-mono">
                  plan id {plan.id} · {plan.maturity ?? 'ga'} · staff retainer
                </p>
                <h3 className="text-2xl font-semibold text-text-primary-v4 mt-2">{plan.name}</h3>
                <p className="text-sm text-text-secondary-v4 mt-2">{plan.short_description}</p>
                <div className="mt-6">
                  <div className="text-3xl font-semibold text-text-primary-v4">
                    {paiseToRupees(plan.price_monthly_paise)}
                    <span className="text-sm font-normal text-text-muted-v4"> /mo</span>
                  </div>
                  <p className="text-xs text-text-muted-v4 mt-1">Monthly cycle from the registry. {CATALOG_TAX_CARD_NOTE}</p>
                </div>
                {plan.retainer_hours_monthly ? (
                  <p className="mt-4 text-sm text-text-secondary-v4">
                    Catalog hours: {plan.retainer_hours_monthly} engineering hours per month.
                  </p>
                ) : null}
                <p className="text-xs text-text-muted-v4 mt-4">
                  Retainer hours are staff work. They do not open a VaultChat desk, a channel host,
                  or a live messaging fleet.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3">
                  <Link
                    href={`/vaulthost/checkout/?plan=${plan.id}&billing=monthly`}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-primary text-sm font-medium"
                  >
                    Order monthly <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/vaulthost/retainers/"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn v4-btn-secondary text-sm font-medium"
                  >
                    Retainer catalog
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
              Questions before you treat this as team chat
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
            <ScrollReveal>
              <div>
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                  Next steps
                </h2>
                <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                  <li>Confirm there is no VaultChat SKU on this page. Do not check out a chat id that is not in the registry.</li>
                  <li>If you already have an account, open portal support and keep the conversation on the ticket thread.</li>
                  <li>If you are a visitor, use the website assistant for plans and checkout, or the contact page for a human.</li>
                  <li>After sign-in, the portal assistant can list account rows and open a ticket when you ask.</li>
                  <li>Read assistant docs before you treat site chat as the AI Gateway or as team messaging.</li>
                  <li>If you need completions, buy an AI Gateway plan and wait for a successful probe. That desk is not VaultChat.</li>
                  <li>If you need staff hours, ask sales about a support or DevOps retainer, or a quoted setup.</li>
                  <li>Keep {CONTACT.email.support} and the service or ticket id when you write to staff.</li>
                </ol>
                <p className="mt-6 text-sm text-text-muted-v4">
                  Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                  {CONTACT.phone.secondary}
                </p>
                <div className="flex flex-wrap gap-4 mt-6">
                  <Link href="/portal/support/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Portal support <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/docs/ai-agent/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Assistant docs <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/ai-gateway/" className="inline-flex items-center gap-2 text-sm text-signal">
                    AI Gateway landing <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/retainers/" className="inline-flex items-center gap-2 text-sm text-signal">
                    Retainers <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/vaulthost/kb/vaultchat-tickets-and-assistants/" className="inline-flex items-center gap-2 text-sm text-signal">
                    How VaultChat maps to tickets and assistants <ArrowRight className="h-4 w-4" />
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
                  <li>No VaultChat SKU, seat tariff, or per-user chat price is published.</li>
                  <li>No customer team-chat host, channel list, thread product, or presence roster.</li>
                  <li>No video huddles, screen share, or native chat mobile apps.</li>
                  <li>No imported channel history and no published chat importer.</li>
                  <li>No LDAP or SAML chat SSO product on this landing.</li>
                  <li>A support ticket is a staff thread. It is not a team messaging fleet.</li>
                  <li>The website assistant cannot open a ticket for an anonymous visitor.</li>
                  <li>The AI Gateway desk is paid completions. It is not VaultChat.</li>
                  <li>Retainers are staff hours. They do not open a VaultChat desk.</li>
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
