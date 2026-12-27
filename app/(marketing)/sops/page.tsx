import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { JsonLd } from '@/components/seo/JsonLd';
import { ArrowRight } from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { CATALOG_TAX_CARD_NOTE } from '@/lib/billing/catalogTaxPresentation';
import { buildItemListJsonLd } from '@/lib/metadata';

type Who = 'Customer' | 'Authorized partner' | 'Staff';
type SopCard = { title: string; who: Who; covers: string; href: string; linkLabel: string };
type SopGroup = { id: string; heading: string; lead: string; cards: SopCard[] };

const GROUPS: SopGroup[] = [
  {
    id: 'customer',
    heading: 'Customer procedures',
    lead: 'These steps belong to the paying account. Work happens in checkout and the signed-in portal. Default fulfillment is staff-managed until a node adapter is assigned.',
    cards: [
      { title: 'Create an account and pay', who: 'Customer', covers: `Sign up, pick a published plan, and pay at checkout. ${CATALOG_TAX_CARD_NOTE}. A proof upload stays pending until staff accept it. Payment alone does not open a console.`, href: '/vaulthost/kb/create-vaulthost-account/', linkLabel: 'Account and checkout guide' },
      { title: 'Wait for credentials, then open the service', who: 'Customer', covers: 'After payment is marked paid, staff save host, login, and console fields on manual fulfillment. Open Portal → Services with the same email. Empty fields mean delivery is still pending.', href: '/vaulthost/kb/access-your-vps/', linkLabel: 'Access your server' },
      { title: 'Enable a module on the account', who: 'Customer', covers: 'Portal → Modules grants account entitlements. Buy the matching plan first when the listing is paid. Roadmap listings stay closed. Enabling a module does not install software onto a server.', href: '/vaulthost/kb/marketplace-enable-modules/', linkLabel: 'Module enable guide' },
      { title: 'Delegate DNS at the registrar', who: 'Customer', covers: 'Save zones and records after a DNS plan is on the account. Public answers follow only after the registrar points the domain at the nameservers you were given.', href: '/vaulthost/dns/', linkLabel: 'DNS landing' },
      { title: 'Open a support ticket', who: 'Customer', covers: 'Portal → Support records a staff thread. Include the service id, when it started, and what you observed. A ticket is not a 24/7 operations floor.', href: '/portal/support/', linkLabel: 'Open support' },
      { title: 'Ask for backup coverage or a restore', who: 'Customer', covers: 'backup-daily writes a paid service row. Coverage and restore go through support. A customer restore calendar is not published. The nightly platform database dump is operator work.', href: '/vaulthost/backup/', linkLabel: 'Backup retainer landing' },
      { title: 'Request staff hours', who: 'Customer', covers: 'Retainers sell monthly staff hours. Remaining hours can appear on the portal ledger. Open support with the task. Customers cannot burn hours from the portal.', href: '/vaulthost/retainers/', linkLabel: 'Retainers landing' },
    ],
  },
  {
    id: 'partner',
    heading: 'Authorized partner procedures',
    lead: 'Reseller desks open only after staff authorize the office. Storefronts show list prices. A custom-domain merchant agreement is a separate legal track.',
    cards: [
      { title: 'Save a brand kit and link a customer', who: 'Authorized partner', covers: 'Save logo, color, support email, and tagline. Link the customer so portal chrome can show the kit. Chrome is co-branding. It is not a custom-domain checkout.', href: '/vaulthost/kb/reseller-brand-portal-chrome/', linkLabel: 'Brand kit guide' },
      { title: 'Mint reseller API keys and spend caps', who: 'Authorized partner', covers: 'Create scoped keys on the reseller console. Set optional spend caps before automating orders. Revoke a compromised key on the same tab.', href: '/vaulthost/kb/reseller-api-keys/', linkLabel: 'API key guide' },
      { title: 'Run the reseller office', who: 'Authorized partner', covers: 'After staff authorize, /portal/reseller lists customers, orders, brand kit, and dual-track finance. Apply first if the office is not on the account.', href: '/vaulthost/reseller/', linkLabel: 'Reseller landing' },
    ],
  },
  {
    id: 'staff',
    heading: 'Staff and operator procedures',
    lead: 'These runbooks stay with staff. The public index names who runs them and what they cover. Secrets, hostnames, and dump files stay off this page.',
    cards: [
      { title: 'Verify a deploy', who: 'Staff', covers: 'Before a production rebuild, operators run production environment validation. After the rebuild they smoke-test the public site, including health, sign-in proxy, and 401/403 guards. Public browser URLs are set before the image build.', href: '/vaulthost/status/', linkLabel: 'Live status probes' },
      { title: 'Cold boot and health order', who: 'Staff', covers: 'A cold start waits for the database, then auth and the data API, then the gateway, then the app. Expect a few minutes. Schema updates run on every app start. If health is still failing after that window, staff open an incident.', href: '/vaulthost/status/', linkLabel: 'Status page' },
      { title: 'Nightly database dump and restore', who: 'Staff', covers: 'Operators keep a nightly database dump for this platform. A named dump can run before an upgrade. Restore replaces current data and is staff-only. This is host operations, not the customer backup-daily SKU.', href: '/vaulthost/backup/', linkLabel: 'Customer backup landing' },
      { title: 'Deliver credentials after payment', who: 'Staff', covers: 'Paid orders wait as pending provisioning until credentials are saved, unless a live adapter is assigned. Staff deliver credentials from the admin desk. The customer reads them on the signed-in service page.', href: '/vaulthost/kb/access-your-vps/', linkLabel: 'Access your server' },
      { title: 'Approve a destructive staff action', who: 'Staff', covers: 'High-risk staff actions wait in the approval queue until two distinct staff members approve. One staff member may reject. Unknown actions fail closed. There is no published hardware-key step on this stack.', href: '/vaulthost/vaultautomation/', linkLabel: 'Dual-control landing' },
      { title: 'Authorize a reseller', who: 'Staff', covers: 'The contact email must already be a portal user. India tax identity is checked. Staff create the reseller row and hand off the office. White-label domain checkout still needs a legal addendum.', href: '/vaulthost/reseller/', linkLabel: 'Reseller landing' },
      { title: 'Respond to an incident', who: 'Staff', covers: 'Staff use public status, the admin overview, the approval queue, fulfillment mode, and connector health. Customer reports arrive as support tickets. A 24/7 operations floor is not published.', href: '/vaulthost/ddos/', linkLabel: 'Incident ticket landing' },
    ],
  },
];

const FAQS = [
  { question: 'Does this page run the procedure?', answer: 'No. This index names the work, who runs it, and the live path. Checkout, the portal, and staff desks are where the work happens. Signed-in guides also live at /portal/sops.' },
  { question: 'Are staff dump and restore steps a customer backup product?', answer: 'No. The nightly platform database dump is operator work. backup-daily is a paid customer retainer. Coverage and restore for that SKU go through support.' },
  { question: 'Is fulfillment unsupervised?', answer: 'Default fulfillment is staff-managed until a node adapter is assigned. Paid orders can wait for credential delivery. This index does not claim an autopilot.' },
  { question: 'What compliance wording do you use?', answer: 'VaultHost uses ISO 27001-aligned controls. Payments use PCI-DSS compliant payment processing via Razorpay.' },
];

const ALL_CARDS = GROUPS.flatMap((group) => group.cards);

export default function PublicSopsPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <JsonLd data={buildItemListJsonLd({ name: 'ELSxGlobal operating procedures', path: '/sops', items: ALL_CARDS.map((card) => ({ name: card.title, path: card.href.replace(/\/+$/, '') || '/' })) })} />
      <PageHeroV4
        eyebrow="SOPs"
        eyebrowIcon="file-text"
        title={<>Shipped operating procedures, grouped. <span className="text-signal">Each card names who runs the work.</span></>}
        description="This index lists customer, authorized-partner, and staff procedures that exist in the product and operator docs. Customer work is checkout and the portal. Default fulfillment is staff-managed. Secrets and internal hostnames stay off this page."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link href="/portal/sops/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium">Signed-in guides <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/vaulthost/kb/" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium">Knowledge base</Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
          <div><div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{GROUPS.length}</div><div className="text-xs sm:text-sm text-text-muted-v4">Audience groups</div></div>
          <div><div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">{ALL_CARDS.length}</div><div className="text-xs sm:text-sm text-text-muted-v4">Indexed procedures</div></div>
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
                      <p className="text-[11px] uppercase tracking-[0.16em] text-signal">{card.who}</p>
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
            <li>Pick the card that matches the work. Read who runs it before you treat a staff dump as a customer restore.</li>
            <li>Customers complete their side in checkout or the signed-in portal. Partners wait until staff authorize the office.</li>
            <li>Staff procedures stay on operator and admin desks. This page does not print dump paths or secret names.</li>
            <li>If a paid service fails to match its landing, open Portal → Support with the service id.</li>
          </ol>
        </div>
      </div>

      <div className="py-12 sm:py-16 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">Questions before you treat this index as a live runbook</h2>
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
            <li>This page indexes shipped procedures. It does not provision a server or restore a database.</li>
            <li>Customer backup-daily is not the operator nightly dump.</li>
            <li>Default fulfillment is staff-managed until a node adapter is assigned.</li>
            <li>A 24/7 operations floor is not published.</li>
            <li>Passwords, keys, and internal hostnames stay off this page.</li>
            <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
            <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
          </ul>
          <p className="mt-6 text-sm text-text-muted-v4">Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} · {CONTACT.phone.secondary}</p>
          <div className="flex flex-wrap gap-4 mt-6">
            <Link href="/portal/" className="inline-flex items-center gap-2 text-sm text-signal">Open the portal <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/manuals/" className="inline-flex items-center gap-2 text-sm text-signal">Manuals <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/vaulthost/kb/public-sops-operating-index/" className="inline-flex items-center gap-2 text-sm text-signal">How this index is grouped <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">Contact sales <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
