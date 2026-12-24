import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { JsonLd } from '@/components/seo/JsonLd';
import { ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { buildItemListJsonLd } from '@/lib/metadata';

type Audience = 'Customer' | 'Authorized partner' | 'Developer' | 'Staff-safe';
type DocCard = { title: string; audience: Audience; badge: string; covers: string; href: string; linkLabel: string };
type DocGroup = { id: string; heading: string; lead: string; cards: DocCard[] };

const GROUPS: DocGroup[] = [
  {
    id: 'customer',
    heading: 'Customer notes',
    lead: 'These pages describe billing, portal work, and support for a paying account. Checkout uses plan-registry prices in INR plus GST. Default fulfillment is staff-managed until a node adapter is assigned.',
    cards: [
      {
        title: 'Customer SLA, billing, and isolation notes',
        audience: 'Customer',
        badge: 'SLA target',
        covers:
          'Portal billing, tenant isolation, and the published SLA target from the claims registry. The SLA figure is a target, not measured history. Compliance wording is ISO 27001-aligned. Payments use PCI-DSS compliant payment processing via Razorpay.',
        href: '/docs/customer/',
        linkLabel: 'Customer docs',
      },
      {
        title: 'How to use shipped product desks',
        audience: 'Customer',
        badge: 'Product manuals',
        covers:
          'The manuals index lists checkout, credentials, DNS, storage, tickets, and signed-in desks. Manuals explain how to use products. This docs hub does not provision a server.',
        href: '/manuals/',
        linkLabel: 'Manuals index',
      },
    ],
  },
  {
    id: 'developer',
    heading: 'Developer and API notes',
    lead: 'These pages are public notes for the TypeScript client and HTTP routes that exist. They list shipped limits. They are not a live fleet, a complete downloadable playground, or a published multi-language kit.',
    cards: [
      {
        title: 'Developer notes and the TypeScript client',
        audience: 'Developer',
        badge: 'TypeScript client',
        covers:
          'Downloadable TypeScript client, public HTTP notes with shipped limits, AI Gateway keys after a live probe, and reseller HTTP after staff authorize. Other language kits are not published yet.',
        href: '/docs/developer/',
        linkLabel: 'Developer docs',
      },
      {
        title: 'Public HTTP notes with shipped limits',
        audience: 'Developer',
        badge: 'HTTP notes',
        covers:
          'The API docs page lists public endpoints: health, GET /api/openapi, AI Gateway chat after a live probe, analytics ingest, and reseller HTTP after staff authorize. Secrets and live customer data stay off that page. It is not a live playground with real keys.',
        href: '/docs/api/',
        linkLabel: 'API docs',
      },
    ],
  },
  {
    id: 'partner',
    heading: 'Authorized partner HTTP notes',
    lead: 'Reseller desks open only after staff authorize the office. Storefront checkout stays on VaultHost at list prices. Buying the reseller SKU does not mint keys.',
    cards: [
      {
        title: 'Reseller HTTP API after staff authorize',
        audience: 'Authorized partner',
        badge: 'Hashed keys',
        covers:
          'Authorized partners call GET and POST /api/v1/reseller with hashed read, provision, or billing keys. POST mutations require Idempotency-Key. order_create needs a linked portal user and uses plan-registry list prices plus GST. Spend caps apply on the key.',
        href: '/docs/partner/',
        linkLabel: 'Partner HTTP notes',
      },
    ],
  },
  {
    id: 'assistant',
    heading: 'Assistants, AI Gateway, and dual-control',
    lead: 'Website chat, portal chat, and the paid AI Gateway desk are three surfaces. Ticket, lead, and memory writes are allowlisted. Irreversible work stays on Action Gateway confirmation, step-up, or two-staff approval.',
    cards: [
      {
        title: 'Assistants, AI Gateway keys, and dual-control',
        audience: 'Developer',
        badge: 'Shipped desks',
        covers:
          'How the website assistant, portal assistant, and paid AI Gateway desk actually ship. Completions stay closed until the configured gateway probe succeeds. There is no unsupervised ops fleet.',
        href: '/docs/ai-agent/',
        linkLabel: 'Assistant docs',
      },
    ],
  },
  {
    id: 'indexes',
    heading: 'Procedures and related indexes',
    lead: 'Manuals explain how to use shipped products. /sops names who runs each procedure. Staff notes stay at a public-safe level. Secrets and internal hostnames stay off this hub.',
    cards: [
      {
        title: 'Who runs each operating procedure',
        audience: 'Staff-safe',
        badge: 'SOP index',
        covers:
          'Customer, authorized-partner, and staff procedures that exist. Checkout and the portal are where customer work happens. A 24/7 operations floor is not published.',
        href: '/sops/',
        linkLabel: 'Operating procedures',
      },
      {
        title: 'Staff notes at a public-safe level',
        audience: 'Staff-safe',
        badge: 'Not indexed',
        covers:
          'Staff operating notes live on a noIndex URL. This public hub does not publish dump files, host passwords, or operator secrets. Who runs deploy verification and credential delivery is named on /sops.',
        href: '/docs/admin/',
        linkLabel: 'Staff notes',
      },
    ],
  },
];

const FAQS = [
  {
    question: 'Does this hub run checkout or open a console?',
    answer:
      'No. This index points at shipped docs pages. Customers pay at checkout and work in the signed-in portal. Default fulfillment is staff-managed until a node adapter is assigned.',
  },
  {
    question: 'What does the partner card describe?',
    answer:
      'The partner docs page is the shipped reseller HTTP manual: hashed keys, staff authorization, list-price orders, spend caps, and Idempotency-Key. Apply at /partners. The office opens after staff authorize.',
  },
  {
    question: 'Are the API notes a live playground?',
    answer:
      'No. /docs/api is public HTTP notes. GET /api/openapi publishes the catalog. The page lists shipped paths and auth limits. It is not a live playground with real keys. Secrets stay off public docs.',
  },
  {
    question: 'What compliance wording do you use?',
    answer:
      'VaultHost uses ISO 27001-aligned controls. Payments use PCI-DSS compliant payment processing via Razorpay.',
  },
];

const ALL_CARDS = GROUPS.flatMap((group) => group.cards);

export default function DocsHubPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <JsonLd
        data={buildItemListJsonLd({
          name: 'ELSxGlobal documentation hub',
          path: '/docs',
          items: ALL_CARDS.map((card) => ({
            name: card.title,
            path: card.href.replace(/\/+$/, '') || '/',
          })),
        })}
      />
      <PageHeroV4
        eyebrow="Documentation"
        eyebrowIcon="file-text"
        title={
          <>
            Shipped docs, grouped.{' '}
            <span className="text-signal">Each card opens a live page.</span>
          </>
        }
        description="This hub indexes customer notes, developer and API notes with shipped limits, authorized partner HTTP notes, assistant and dual-control notes, product manuals, and operating procedures. Secrets and internal hostnames stay off this page."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/manuals/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Product manuals <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/sops/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Operating procedures
          </Link>
        </div>
      </PageHeroV4>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-2 mb-4">
        <div className="p-6 rounded-2xl bg-ink-surface border border-hairline">
          <h2 className="text-base font-semibold text-text-primary-v4">Dual-control stays on</h2>
          <p className="text-sm text-text-secondary-v4 mt-2 max-w-3xl leading-relaxed">
            Website chat and portal chat answer from tools. Ticket, lead, and memory writes are
            allowlisted and audit-logged. Cloud mutations stay on Action Gateway confirmation,
            step-up, or two-staff approval. The assistants do not reboot production on their own.
          </p>
        </div>
      </section>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
          <div>
            <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{GROUPS.length}</div>
            <div className="text-xs sm:text-sm text-text-muted-v4">Doc groups</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{ALL_CARDS.length}</div>
            <div className="text-xs sm:text-sm text-text-muted-v4">Indexed pages</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff</div>
            <div className="text-xs sm:text-sm text-text-muted-v4">Default fulfillment</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No secrets</div>
            <div className="text-xs sm:text-sm text-text-muted-v4">On this public hub</div>
          </div>
        </div>
      </div>

      {GROUPS.map((group) => (
        <div key={group.id} className="py-12 sm:py-16 border-b border-hairline">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <ScrollReveal>
              <div className="mb-8 sm:mb-10">
                <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-3">{group.heading}</h2>
                <p className="text-text-secondary-v4 max-w-3xl text-base sm:text-lg">{group.lead}</p>
              </div>
            </ScrollReveal>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.cards.map((card) => (
                <li key={card.title}>
                  <Link href={card.href} className="block h-full">
                    <PanelCard className="v4-panel h-full flex flex-col p-5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[11px] uppercase tracking-[0.16em] text-signal">{card.audience}</p>
                        <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-ink-surface-2 border border-hairline text-text-muted-v4">
                          {card.badge}
                        </span>
                      </div>
                      <h3 className="mt-2 text-lg font-semibold text-text-primary-v4">{card.title}</h3>
                      <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary-v4">{card.covers}</p>
                      <span className="mt-4 inline-flex items-center gap-1 text-sm text-signal">
                        {card.linkLabel}
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </PanelCard>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ))}

      <div className="py-12 sm:py-16 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
            Questions before you treat this hub as a live console
          </h2>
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

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">Limits on this hub</h2>
          <ul className="space-y-2 text-sm text-text-secondary-v4 max-w-3xl">
            <li>This page indexes shipped docs. It does not provision a server or restore a database.</li>
            <li>Manuals explain how to use products. /sops names who runs each procedure.</li>
            <li>Partner HTTP notes describe hashed reseller keys after staff authorize. Checkout stays on VaultHost.</li>
            <li>API notes list public endpoints and auth limits. The page is not a live playground with real keys.</li>
            <li>Default fulfillment is staff-managed until a node adapter is assigned.</li>
            <li>A 24/7 operations floor is not published.</li>
            <li>Passwords, keys, and internal hostnames stay off this page.</li>
            <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
            <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
          </ul>
          <p className="mt-6 text-sm text-text-muted-v4">
            Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}
          </p>
          <div className="flex flex-wrap gap-4 mt-6">
            <Link href="/portal/" className="inline-flex items-center gap-2 text-sm text-signal">
              Open the portal <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/kb/" className="inline-flex items-center gap-2 text-sm text-signal">
              Knowledge base <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/docs/partner/" className="inline-flex items-center gap-2 text-sm text-signal">
              Partner HTTP notes <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
              Contact sales <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
