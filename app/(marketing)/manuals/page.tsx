import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { JsonLd } from '@/components/seo/JsonLd';
import { ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { buildItemListJsonLd } from '@/lib/metadata';

type Audience = 'Customer' | 'Authorized partner' | 'Developer' | 'Staff-safe';
type ManualCard = { title: string; audience: Audience; covers: string; href: string; linkLabel: string };
type ManualGroup = { id: string; heading: string; lead: string; cards: ManualCard[] };

const GROUPS: ManualGroup[] = [
  {
    id: 'customer',
    heading: 'Customer manuals',
    lead: 'These guides show how to use shipped account desks. Work happens in checkout and the signed-in portal. Default fulfillment is staff-managed until a node adapter is assigned. Payment alone does not open a console.',
    cards: [
      { title: 'Create an account and start checkout', audience: 'Customer', covers: `Sign up, pick a published plan, and pay at checkout. ${CATALOG_TAX_CARD_NOTE}. A proof upload stays pending until staff accept it. Prices come from the plan registry.`, href: '/vaulthost/kb/create-vaulthost-account/', linkLabel: 'Account and checkout guide' },
      { title: 'Pay, then wait for credentials', audience: 'Customer', covers: 'Checkout success is Paid. Credentials appear on the signed-in service after staff save them on manual fulfillment. Empty fields mean delivery is still pending.', href: '/vaulthost/kb/upi-cards-netbanking-payments/', linkLabel: 'Checkout and proof guide' },
      { title: 'Open the server you purchased', audience: 'Customer', covers: 'After credentials are saved, open Portal → Services with the same email. Use the console on that service page. This index does not print host passwords.', href: '/vaulthost/kb/access-your-vps/', linkLabel: 'Access your server' },
      { title: 'Open shared hosting, WordPress, mail, or the builder', audience: 'Customer', covers: 'Wait for staff credentials, then open the matching service desk. Payment does not publish a live site, create a mailbox pack, or open a builder editor.', href: '/vaulthost/kb/open-shared-hosting-after-credentials/', linkLabel: 'Shared hosting guide' },
      { title: 'Install WordPress after credentials', audience: 'Customer', covers: 'Buy the published WordPress plan, wait for staff credentials, then queue the portal install. That install does not add live blocking or a certificate.', href: '/vaulthost/kb/install-wordpress-after-credentials/', linkLabel: 'WordPress guide' },
      { title: 'Create a mailbox after credentials', audience: 'Customer', covers: 'Buy a published email plan, wait for staff credentials, then create mailboxes on that service. Payment does not create the mailbox pack.', href: '/vaulthost/kb/create-mailbox-after-credentials/', linkLabel: 'Mailbox guide' },
      { title: 'Enable a module on the account', audience: 'Customer', covers: 'Portal → Modules grants account entitlements. Buy the matching plan first when the listing is paid. Roadmap listings stay closed. Enabling a module does not install software onto a server.', href: '/vaulthost/kb/marketplace-enable-modules/', linkLabel: 'Module enable guide' },
      { title: 'Save DNS records, then delegate the domain', audience: 'Customer', covers: 'Save zones and records after a DNS plan is on the account. Public answers follow only after the registrar points the domain at the nameservers you were given.', href: '/vaulthost/dns/', linkLabel: 'DNS landing' },
      { title: 'Store files on the account file desk', audience: 'Customer', covers: 'Create buckets and upload from the signed-in storage desk. Bytes sit on this deployment unless an adapter is configured. A global replica map is not published.', href: '/vaulthost/storage/', linkLabel: 'Storage landing' },
      { title: 'Open a support ticket', audience: 'Customer', covers: 'Portal → Support records a staff thread. Include the service id, when it started, and what you observed. A ticket is not a 24/7 operations floor.', href: '/portal/support/', linkLabel: 'Open support' },
      { title: 'Read invoices and turn on authenticator TOTP', audience: 'Customer', covers: 'Invoices appear on the signed-in billing desk after a paid order. Optional authenticator TOTP lives on the profile. Hardware security keys are not a published flow.', href: '/vaulthost/kb/gst-invoices-indian-enterprises/', linkLabel: 'Invoice guide' },
      { title: 'Ask for backup coverage or a restore', audience: 'Customer', covers: 'backup-daily writes a paid service row. Coverage and restore go through support. A customer restore calendar is not published. The nightly platform database dump is operator work.', href: '/vaulthost/kb/backup-retainer-inventory/', linkLabel: 'Backup retainer guide' },
    ],
  },
  {
    id: 'desks',
    heading: 'Signed-in product desks',
    lead: 'Cloud cards below point at honesty landings and KB articles that already match shipped desks. Inventory is tenant-scoped until an adapter reports runtime.',
    cards: [
      { title: 'Open the cloud desk hub', audience: 'Customer', covers: 'Storage, managed databases, DNS, KV, workers, pages, queues, tunnels, containers, CDN policy, WAF policy, and the AI Gateway desk. Runtime adapters report on the desk.', href: '/vaulthost/cloud/', linkLabel: 'Cloud hub' },
      { title: 'Store CDN or WAF policy', audience: 'Customer', covers: 'CDN plans store origin, domain, and cache TTL. WAF plans store detect or block policy. Adapter status stays later. Cache hit rates and blocked counts stay unpublished.', href: '/vaulthost/kb/cdn-policy-inventory/', linkLabel: 'CDN policy guide' },
      { title: 'Mint an AI Gateway key', audience: 'Customer', covers: 'Buy a published AI Gateway plan, mint a key on the portal AI desk, and send a completion only after the gateway probe succeeds. There is no pipeline SKU.', href: '/vaulthost/kb/open-ai-gateway-desk/', linkLabel: 'AI Gateway guide' },
      { title: 'Buy analytics-starter and mint a write key', audience: 'Customer', covers: 'Create a site on the analytics desk, store the write key once, ingest events, and query stored counts. Empty counts mean no events yet. There is no browser script.', href: '/vaulthost/kb/vaultanalytics-first-party/', linkLabel: 'Analytics guide' },
      { title: 'Open a deal room', audience: 'Customer', covers: 'Signed-in rooms store titled notes and email invites. Account files sit on storage. A virtual data room fleet is not published.', href: '/vaulthost/kb/deal-room-notes-and-storage/', linkLabel: 'Deal room guide' },
      { title: 'Read remaining retainer hours', audience: 'Customer', covers: 'Retainers sell monthly staff hours. Remaining hours can appear on the portal ledger. Open support with the task. Customers cannot burn hours from the portal.', href: '/vaulthost/kb/retainer-hour-inventory/', linkLabel: 'Retainer hours guide' },
    ],
  },
  {
    id: 'partner',
    heading: 'Authorized partner manuals',
    lead: 'Reseller desks open only after staff authorize the office. Storefronts show list prices. A custom-domain merchant agreement is a separate legal track.',
    cards: [
      { title: 'Apply, then wait for staff authorize', audience: 'Authorized partner', covers: 'Apply first if the office is not on the account. Buying the reseller SKU is not enough. After staff authorize, the office lists customers, orders, brand kit, and dual-track finance.', href: '/vaulthost/kb/reseller-office-inventory/', linkLabel: 'Reseller office guide' },
      { title: 'Save a brand kit and link a customer', audience: 'Authorized partner', covers: 'Save logo, color, support email, and tagline. Link the customer so portal chrome can show the kit. Chrome is co-branding. It is not a custom-domain checkout.', href: '/vaulthost/kb/reseller-brand-portal-chrome/', linkLabel: 'Brand kit guide' },
      { title: 'Mint reseller API keys and spend caps', audience: 'Authorized partner', covers: 'Create scoped keys on the reseller console. Set optional spend caps before automating orders. Revoke a compromised key on the same tab.', href: '/vaulthost/kb/reseller-api-keys/', linkLabel: 'API key guide' },
      { title: 'Read the partner HTTP notes', audience: 'Authorized partner', covers: 'Authorized partners use the public partner API landing after staff authorize the office. This index does not print live keys or spend-cap secrets.', href: '/vaulthost/partner-api/', linkLabel: 'Partner API landing' },
    ],
  },
  {
    id: 'developer',
    heading: 'Developer and docs manuals',
    lead: 'These pages exist as public docs. This index links them with shipped limits. It does not treat leftover architecture copy as a live fleet, a complete downloadable spec, or unsupervised agents.',
    cards: [
      { title: 'Use the TypeScript client', audience: 'Developer', covers: 'The VaultHost TypeScript SDK and the public HTTP notes are the published client path. Other language kits are not published yet.', href: '/vaulthost/kb/typescript-sdk-quickstart/', linkLabel: 'SDK quickstart' },
      { title: 'Open the public HTTP notes', audience: 'Developer', covers: 'The API docs page lists public endpoints and auth limits: health, GET /api/openapi, AI Gateway chat after a live probe, analytics ingest, and reseller HTTP after staff authorize. Secrets and live customer data are not documented there. The page is not a live playground with real keys.', href: '/docs/api/', linkLabel: 'API docs' },
      { title: 'Read customer SLA and billing notes', audience: 'Developer', covers: 'The customer docs page covers portal billing, ISO 27001-aligned wording, and PCI-DSS compliant payment processing via Razorpay. An SLA percentage is a target, not measured history.', href: '/docs/customer/', linkLabel: 'Customer docs' },
      { title: 'Read assistant and AI Gateway notes', audience: 'Developer', covers: 'Website assistant, portal assistant, and the paid AI Gateway desk are separate. Ticket and lead writes are allowlisted. There is no unsupervised autopilot.', href: '/docs/ai-agent/', linkLabel: 'Assistant docs' },
    ],
  },
  {
    id: 'staff',
    heading: 'Staff manuals at a public-safe level',
    lead: 'Operator runbooks stay with staff. This public index names the desks and points at live status. Secrets, dump files, and internal hostnames stay off this page.',
    cards: [
      { title: 'See who runs each procedure', audience: 'Staff-safe', covers: 'Manuals explain how to use shipped products. The SOP index names who runs checkout, credential delivery, nightly dump, dual-control, and incident response.', href: '/sops/', linkLabel: 'Operating procedures' },
      { title: 'Read live control-plane status', audience: 'Staff-safe', covers: 'Public status probes this website. Those probes are not a customer attack graph and not a published uptime history. Staff open an incident when health stays down.', href: '/vaulthost/status/', linkLabel: 'Status page' },
      { title: 'Confirm signed-in guides after login', audience: 'Staff-safe', covers: 'Customers and partners read published procedures at Portal → Operating guides. Staff runbooks stay on the admin SOP console.', href: '/portal/sops/', linkLabel: 'Signed-in guides' },
    ],
  },
];

const FAQS = [
  { question: 'How is this page different from /sops?', answer: 'Manuals explain how to use shipped products: portal desks, checkout, credentials, DNS, and support. /sops names who runs each procedure. Neither page provisions a server.' },
  { question: 'Does this page dump every knowledge-base title?', answer: 'No. This index links honesty landings and KB articles that already match shipped desks. Leftover object-API titles stay on the knowledge base until those articles are rewritten. Use the storage landing for the live file desk.' },
  { question: 'Is fulfillment unsupervised?', answer: 'Default fulfillment is staff-managed until a node adapter is assigned. Paid orders can wait for credential delivery. This index does not claim an autopilot.' },
  { question: 'What compliance wording do you use?', answer: 'VaultHost uses ISO 27001-aligned controls. Payments use PCI-DSS compliant payment processing via Razorpay.' },
];

const ALL_CARDS = GROUPS.flatMap((group) => group.cards);

export default function PublicManualsPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <JsonLd data={buildItemListJsonLd({ name: 'ELSxGlobal product manuals', path: '/manuals', items: ALL_CARDS.map((card) => ({ name: card.title, path: card.href.replace(/\/+$/, '') || '/' })) })} />
      <PageHeroV4
        eyebrow="Manuals"
        eyebrowIcon="file-text"
        title={<>Shipped product manuals, grouped. <span className="text-signal">Each card opens a live guide.</span></>}
        description="This index lists customer, authorized-partner, developer, and staff-safe manuals for products that exist. Manuals explain how to use checkout, portal desks, credentials, DNS, and support. /sops names who runs each procedure. Secrets and internal hostnames stay off this page."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link href="/vaulthost/kb/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium">Knowledge base <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/sops/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium">Operating procedures</Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
          <div><div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{GROUPS.length}</div><div className="text-xs sm:text-sm text-text-muted-v4">Audience groups</div></div>
          <div><div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{ALL_CARDS.length}</div><div className="text-xs sm:text-sm text-text-muted-v4">Indexed manuals</div></div>
          <div><div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff</div><div className="text-xs sm:text-sm text-text-muted-v4">Default fulfillment</div></div>
          <div><div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">No secrets</div><div className="text-xs sm:text-sm text-text-muted-v4">On this public index</div></div>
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
                      <p className="text-[11px] uppercase tracking-[0.16em] text-signal">{card.audience}</p>
                      <h3 className="mt-2 text-lg font-semibold text-text-primary-v4">{card.title}</h3>
                      <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary-v4">{card.covers}</p>
                      <span className="mt-4 inline-flex items-center gap-1 text-sm text-signal">{card.linkLabel}<ArrowRight className="h-4 w-4" /></span>
                    </PanelCard>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ))}

      <div className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">How to use this index</h2>
          <ol className="max-w-3xl mx-auto mt-10 space-y-3 text-sm sm:text-base text-text-secondary-v4 list-decimal list-inside">
            <li>Pick the card that matches the product. Open the live guide, then complete the work in checkout or the signed-in portal.</li>
            <li>Wait for staff credentials after payment. Empty console fields mean delivery is still pending.</li>
            <li>Use /sops when you need to know who runs a procedure. Use /manuals when you need to know how to use a shipped desk.</li>
            <li>If a paid service fails to match its landing, open Portal → Support with the service id.</li>
          </ol>
        </div>
      </div>

      <div className="py-12 sm:py-16 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">Questions before you treat this index as a live console</h2>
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
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-4">Limits on this index</h2>
          <ul className="space-y-2 text-sm text-text-secondary-v4 max-w-3xl">
            <li>This page indexes shipped manuals. It does not provision a server or restore a database.</li>
            <li>Manuals explain how to use products. /sops names who runs each procedure.</li>
            <li>Default fulfillment is staff-managed until a node adapter is assigned.</li>
            <li>A 24/7 operations floor is not published.</li>
            <li>Leftover object-API knowledge-base titles are not indexed here. Use the storage landing for the live file desk.</li>
            <li>Passwords, keys, and internal hostnames stay off this page.</li>
            <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
            <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
          </ul>
          <p className="mt-6 text-sm text-text-muted-v4">Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}</p>
          <div className="flex flex-wrap gap-4 mt-6">
            <Link href="/portal/" className="inline-flex items-center gap-2 text-sm text-signal">Open the portal <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/vaulthost/services/" className="inline-flex items-center gap-2 text-sm text-signal">Shipped landings <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/vaulthost/kb/public-manuals-product-index/" className="inline-flex items-center gap-2 text-sm text-signal">How this index is grouped <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">Contact sales <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
