import Link from 'next/link';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  ArrowRight,
  Handshake,
  KeyRound,
  Receipt,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import { CONTACT } from '@/lib/contact';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const RESELLER_PLAN = getPlan('reseller-hosting-starter');

const PATH_STEPS = [
  'Apply at /partners/ with jurisdiction tax identity. India reseller records require GSTIN. The form stores a pending application.',
  'Wait for staff to authorize an active reseller on a registered portal user. Buying reseller-hosting-starter writes a paid service row. Keys cannot call /api/v1/reseller until that staff step.',
  'Sign in and open /portal/reseller/. Mint a read, provision, or billing key. Copy the secret once. Later lists show only a prefix.',
  'Link each customer with link_customer after that email already belongs to a portal user. order_create refuses an unlinked customer.',
  'POST order_create with a unique Idempotency-Key. Prices come from the plan registry. Default payment is the customer paying on VaultHost checkout.',
];

const KEY_KINDS = [
  {
    title: 'read',
    detail:
      'GET /api/v1/reseller returns this reseller’s snapshot: company row, linked customers, orders, services, ledger, payouts, catalog list prices, and key prefixes. Mutations stay closed.',
  },
  {
    title: 'provision',
    detail:
      'Adds invite, link_customer, and order_create. POST mutations require Idempotency-Key. Spend caps on the key still apply to order_create.',
  },
  {
    title: 'billing',
    detail:
      'Adds order_create and report export scope. Invite and link_customer stay on a provision key or the signed-in office. Statement CSV stays on the session console.',
  },
];

const FAQS = [
  {
    question: 'Does this landing describe a public wholesale API?',
    answer:
      'No. This page is the short HTTP landing for the shipped reseller API: hashed keys after staff authorize, Idempotency-Key, list-price orders, and spend caps. Full notes live at /docs/partner/. The office landing is /vaulthost/reseller/. Apply at /partners/.',
  },
  {
    question: 'Does buying the reseller SKU unlock the API?',
    answer: RESELLER_PLAN
      ? `No. ${RESELLER_PLAN.name} (${RESELLER_PLAN.id}) is ${paiseToRupees(RESELLER_PLAN.price_monthly_paise)} per month from the plan registry. Tax at checkout follows the buyer billing country. Settlement stays INR. Checkout writes a paid service row. Staff still authorize an active reseller before keys can call /api/v1/reseller.`
      : 'No. Checkout writes a paid service row. Staff authorize an active reseller before keys can call the partner API.',
  },
  {
    question: 'Can order_create invent a customer or a private price?',
    answer:
      'No. The customer must already be a portal user and linked to this reseller. plan_id must exist in the plan registry. The order uses registry list prices plus the buyer billing country tax profile. Settlement stays INR. A storefront slug still checks out on VaultHost.',
  },
  {
    question: 'When does credit drawdown run?',
    answer:
      'use_credit works only when settlement_mode on the authorized reseller is wholesale_invoice and remaining credit covers the order. Otherwise the order stays pending_payment until the customer pays. Staff record payouts. Automatic bank transfer is not published.',
  },
  {
    question: 'Where do webhooks get registered?',
    answer:
      'Authorized resellers register https URLs on the signed-in office. Events are order.created, order.paid, payout.recorded, and customer.linked. Deliveries are HMAC-SHA256 signed. Webhook secrets are shown once.',
  },
  {
    question: 'How do I ask for partner scope that is not on this landing?',
    answer: `Use the contact page, ${CONTACT.email.sales}, or ${CONTACT.phone.primary}. A quoted partner setup is scoped by sales. It is not a catalog SKU until it is added to the plan registry.`,
  },
];

export default function PartnerApiPage() {
  return (
    <div className="v4-page bg-ink min-h-screen pb-24">
      <PageHeroV4
        eyebrow="Partner API"
        eyebrowIcon="globe"
        title={
          <>
            Reseller HTTP after staff authorize.{' '}
            <span className="text-signal">Hashed keys, list prices, spend caps.</span>
          </>
        }
        description="Authorized partners call GET and POST /api/v1/reseller with a hashed reseller key. Mutations need Idempotency-Key. Orders use plan-registry list prices. The office opens after staff authorize. Checkout stays on VaultHost. Lead reasons are data sovereignty, INR plus GST invoices, and local engineering support."
      >
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link
            href="/partners/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-primary text-sm font-medium"
          >
            Apply as a partner <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/docs/partner/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-btn v4-btn-secondary text-sm font-medium"
          >
            Full partner HTTP notes
          </Link>
        </div>
      </PageHeroV4>

      <div className="py-8 sm:py-12 border-y border-hairline bg-ink-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Staff authorize</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Keys work after an active reseller row</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Hashed keys</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Secret shown once; store keeps a hash</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">Idempotency-Key</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Required on POST mutations</div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-semibold text-text-primary-v4 mb-1">List prices</div>
              <div className="text-xs sm:text-sm text-text-muted-v4">Registry prices; tax follows buyer country</div>
            </div>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center mb-12 sm:mb-16">
              <h2 className="v4-display text-3xl sm:text-4xl lg:text-5xl font-bold text-text-primary-v4 mb-4">
                Partner path before the first API call
              </h2>
              <p className="text-text-secondary-v4 max-w-2xl mx-auto text-base sm:text-lg">
                Staff authorize the reseller. The partner then mints keys in the office. Public notes
                on this landing stay on shipped routes. Secrets stay off this page.
              </p>
            </div>
          </ScrollReveal>
          <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside max-w-3xl mx-auto">
            {PATH_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              What the partner HTTP API actually exposes
            </h2>
            <p className="text-text-secondary-v4 text-center max-w-2xl mx-auto mb-8">
              The public partner surface is /api/v1/reseller. Session office reads stay on GET
              /api/reseller/console after sign-in. Catalog prices on the snapshot come from the plan
              registry. Empty customer and order lists stay empty.
            </p>
          </ScrollReveal>
          <pre className="p-4 rounded-2xl bg-ink border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`GET /api/v1/reseller
Authorization: Bearer <reseller_api_key>
# or x-api-key: <reseller_api_key>

POST /api/v1/reseller
Authorization: Bearer <reseller_api_key>
Idempotency-Key: <8-128 chars>
Content-Type: application/json`}
          </pre>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <PanelCard className="v4-panel p-6 space-y-3">
              <KeyRound className="w-8 h-8 text-signal" />
              <h3 className="text-lg font-medium text-text-primary-v4">Hashed keys</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Mint keys on /portal/reseller/. The secret is shown once. The store keeps a hash
                and a prefix. Revoke a compromised key on the same tab. An inactive key or an
                inactive reseller returns unauthorized or reseller_inactive.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6 space-y-3">
              <Users className="w-8 h-8 text-signal" />
              <h3 className="text-lg font-medium text-text-primary-v4">Linked portal users</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                link_customer requires an email that already belongs to a portal user. invite
                stores a one-time token for that email. This landing does not publish a customer
                invite-accept URL. order_create still needs a linked existing user.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6 space-y-3">
              <Receipt className="w-8 h-8 text-signal" />
              <h3 className="text-lg font-medium text-text-primary-v4">List-price orders</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                order_create writes a hosting order with reseller_id. Amounts come from the plan
                registry plus the buyer billing country tax profile. Settlement stays INR. Default
                path is pending_payment until the customer pays on VaultHost. Fulfillment waits for
                atomic claim after payment.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              POST actions
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <PanelCard className="v4-panel p-6 space-y-3">
              <h3 className="text-lg font-medium text-text-primary-v4">invite</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Body needs action invite and a valid email. The response includes inviteId,
                expiresAt, and a one-time token. Share that token securely. Linking for
                order_create still uses an existing portal user.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6 space-y-3">
              <h3 className="text-lg font-medium text-text-primary-v4">link_customer</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Body needs action link_customer and the customer email. The email must already be
                a portal user. A reseller cannot link their own login as a customer. Success
                writes the reseller_customers row.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6 space-y-3">
              <h3 className="text-lg font-medium text-text-primary-v4">order_create</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Body needs action order_create, plan_id, billing_cycle, and customer_user_id or
                customer_email. Optional billing_country selects the buyer tax profile; a missing
                country uses the checkout India default. Settlement stays INR. Optional domain,
                location, and os are fulfillment labels. Optional use_credit draws wholesale credit
                when that settlement mode is on the reseller.
              </p>
            </PanelCard>
          </div>
          <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`{
  "action": "order_create",
  "plan_id": "vps-standard",
  "billing_cycle": "monthly",
  "customer_email": "client@example.com",
  "use_credit": false
}`}
          </pre>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Key kinds, scopes, and spend caps
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {KEY_KINDS.map((item) => (
              <PanelCard key={item.title} className="v4-panel p-6 space-y-3">
                <h3 className="text-lg font-medium text-text-primary-v4 font-mono">{item.title}</h3>
                <p className="text-sm text-text-secondary-v4 leading-relaxed">{item.detail}</p>
              </PanelCard>
            ))}
          </div>
          <PanelCard className="v4-panel p-6 space-y-3">
            <h3 className="text-lg font-medium text-text-primary-v4">Spend caps on order_create</h3>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              A key may carry max_order_paise and daily_spend_cap_paise. The pre-check estimates
              registry price plus the buyer billing country tax profile. Settlement stays INR. An
              order over the per-order cap, or a daily total that would exceed the daily cap,
              returns spend_cap_exceeded. Daily used increments after a successful create. Caps
              left empty stay unlimited on that key.
            </p>
          </PanelCard>
          <PanelCard className="v4-panel p-6 space-y-3">
            <h3 className="text-lg font-medium text-text-primary-v4">Idempotency-Key on mutations</h3>
            <ul className="space-y-2 text-sm text-text-secondary-v4 list-disc pl-5">
              <li>POST requires Idempotency-Key with 8 to 128 characters. A missing or short key returns 400.</li>
              <li>The same key with the same body replays the stored response for 24 hours.</li>
              <li>The same key with a different body returns 409 idempotency_conflict.</li>
              <li>Use a new key for each distinct invite, link, or order. Retry the same key after a network drop.</li>
            </ul>
          </PanelCard>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Storefront, checkout, webhooks, and statements
            </h2>
          </ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PanelCard className="v4-panel p-6 space-y-3">
              <Store className="w-8 h-8 text-signal" />
              <h3 className="text-lg font-medium text-text-primary-v4">List-price storefront</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                After staff authorize, a reseller may publish /r/[slug]. The public payload is
                company name, brand kit, and registry list prices. Checkout stays on VaultHost so
                GST invoices stay intact. A slug is branded inventory on this platform.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6 space-y-3">
              <ShieldCheck className="w-8 h-8 text-signal" />
              <h3 className="text-lg font-medium text-text-primary-v4">HMAC webhooks</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Register https endpoints on the office. Deliveries send X-VaultHost-Event,
                X-VaultHost-Timestamp, X-VaultHost-Signature as sha256 HMAC of timestamp plus raw
                body, and X-VaultHost-Delivery. Verify with the secret shown once at create.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6 space-y-3">
              <Handshake className="w-8 h-8 text-signal" />
              <h3 className="text-lg font-medium text-text-primary-v4">Session statement export</h3>
              <p className="text-sm text-text-secondary-v4 leading-relaxed">
                Statement CSV stays on the signed-in office: GET /api/reseller/console?export=statement,
                or format=json. Staff still record payouts with GST, TDS, and UTR. Automatic bank
                transfer is not published. That session path is separate from /api/v1/reseller.
              </p>
            </PanelCard>
            <PanelCard className="v4-panel p-6 space-y-3">
              <h3 className="text-lg font-medium text-text-primary-v4">HTTP limits callers should expect</h3>
              <ul className="space-y-2 text-sm text-text-secondary-v4 list-disc pl-5">
                <li>401 — missing, unknown, or inactive reseller API key.</li>
                <li>403 — inactive reseller, missing key scope, or customer not linked.</li>
                <li>400 — missing Idempotency-Key, unknown action, invalid plan, or missing customer identity.</li>
                <li>409 — Idempotency-Key reused with a different JSON body.</li>
                <li>402 — use_credit requested and remaining wholesale credit is too small.</li>
                <li>429 — order_create would exceed max_order_paise or daily_spend_cap_paise.</li>
              </ul>
              <p className="text-xs text-text-muted-v4">
                Public error bodies stay generic. They do not print internal hostnames, stack traces, or
                key hashes.
              </p>
            </PanelCard>
          </div>
        </div>
      </div>

      <div className="py-12 sm:py-16 lg:py-24 bg-ink-surface border-y border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 text-center mb-4">
              Questions before you treat this as a public wholesale API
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
            <div>
              <h2 className="v4-display text-3xl sm:text-4xl font-bold text-text-primary-v4 mb-6">
                Next steps
              </h2>
              <ol className="space-y-3 text-text-secondary-v4 text-sm sm:text-base list-decimal list-inside">
                <li>Apply at /partners/ if you want an office. Buying reseller-hosting-starter does not skip staff authorization.</li>
                <li>After staff authorize, mint a hashed key on /portal/reseller/. Copy the secret once.</li>
                <li>Link customers before order_create. Use a unique Idempotency-Key on each POST.</li>
                <li>Read full HTTP notes at /docs/partner/. The office landing is /vaulthost/reseller/.</li>
                <li>Keep {CONTACT.email.support} and the application or ticket id when you write to staff.</li>
              </ol>
              <p className="mt-6 text-sm text-text-muted-v4">
                Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
                {CONTACT.phone.secondary}
              </p>
              <div className="flex flex-wrap gap-4 mt-6">
                <Link href="/docs/partner/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Partner HTTP notes <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/reseller/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Reseller landing <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/partners/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Partner apply <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/portal/reseller/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Reseller office <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/vaulthost/kb/reseller-api-keys/" className="inline-flex items-center gap-2 text-sm text-signal">
                  API key guide <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href="/contact/" className="inline-flex items-center gap-2 text-sm text-signal">
                  Contact <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <PanelCard className="v4-panel p-6">
              <h3 className="text-xl font-medium text-text-primary-v4 mb-3">Limits on this landing</h3>
              <ul className="space-y-3 text-sm text-text-secondary-v4">
                <li>Buying reseller-hosting-starter does not mint keys or open the office.</li>
                <li>This page does not publish a commission rate, a partner count, or a wholesale discount table.</li>
                <li>Custom-domain storefront and merchant-of-record checkout are unpublished.</li>
                <li>Automatic bank transfer is unpublished. Staff record GST and TDS payouts.</li>
                <li>Per-SKU wholesale price overrides are unpublished. List prices stay on the registry.</li>
                <li>Session console CSV export is GET /api/reseller/console after sign-in. That path is separate from /api/v1/reseller.</li>
                <li>GET /api/openapi is a path list. Leftover catalog prose is not a live playground with real keys.</li>
                <li>ISO 27001-aligned is the compliance phrase used here. A facility certification is not claimed.</li>
                <li>Payments use PCI-DSS compliant payment processing via Razorpay.</li>
              </ul>
            </PanelCard>
          </div>
        </div>
      </div>
    </div>
  );
}
