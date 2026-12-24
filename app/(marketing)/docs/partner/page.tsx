import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Handshake,
  KeyRound,
  Receipt,
  ShieldCheck,
  Store,
  Users,
} from 'lucide-react';
import { PageHeroV4 } from '@/components/ui/page-hero-v4';
import { PanelCard } from '@/components/ui/panel-card';
import { CONTACT } from '@/lib/contact';
import { getPlan, paiseToRupees } from '@/lib/platform/plan-registry';

const RESELLER_PLAN = getPlan('reseller-hosting-starter');

const PATH_STEPS = [
  'Apply at /partners/ with jurisdiction tax identity. India reseller records require GSTIN. The form stores a pending application.',
  'Wait for staff to authorize an active reseller on a registered portal user. Buying reseller-hosting-starter writes a paid service row. The office opens after that staff step.',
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
    q: 'Does this manual describe a SaaS vendor integration spec?',
    a: 'This page documents the shipped reseller HTTP API: hashed keys, staff authorization, list-price orders, spend caps, and Idempotency-Key. Apply at /partners/. The office landing is /vaulthost/reseller/. The short HTTP landing is /vaulthost/partner-api/.',
  },
  {
    q: 'Does buying the reseller SKU unlock the API?',
    a: RESELLER_PLAN
      ? `No. ${RESELLER_PLAN.name} (${RESELLER_PLAN.id}) is ${paiseToRupees(RESELLER_PLAN.price_monthly_paise)} per month from the plan registry. Tax at checkout follows the buyer billing country. Settlement stays INR. Checkout writes a paid service row. Staff still authorize an active reseller before keys can call /api/v1/reseller.`
      : 'No. Checkout writes a paid service row. Staff authorize an active reseller before keys can call the partner API.',
  },
  {
    q: 'Can order_create invent a customer or a private price?',
    a: 'No. The customer must already be a portal user and linked to this reseller. plan_id must exist in the plan registry. The order uses registry list prices plus the buyer billing country tax profile. Settlement stays INR. A storefront slug still checks out on VaultHost.',
  },
  {
    q: 'When does credit drawdown run?',
    a: 'use_credit works only when settlement_mode on the authorized reseller is wholesale_invoice and remaining credit covers the order. Otherwise the order stays pending_payment until the customer pays. Staff record payouts. Automatic bank transfer is not published.',
  },
  {
    q: 'Where do webhooks get registered?',
    a: 'Authorized resellers register https URLs on the signed-in office. Events are order.created, order.paid, payout.recorded, and customer.linked. Deliveries are HMAC-SHA256 signed. Webhook secrets are shown once.',
  },
];

export default function PartnerDocsPage() {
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
        eyebrow="Partner HTTP notes"
        title={
          <>
            Reseller API after staff authorize.{' '}
            <span className="text-signal">Hashed keys, list prices, spend caps.</span>
          </>
        }
        description="Authorized partners call GET and POST /api/v1/reseller with a hashed reseller key. Mutations need Idempotency-Key. Orders use plan-registry list prices. The office opens after staff authorize. Checkout stays on VaultHost."
      />

      <section className="v4-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="p-6 rounded-2xl bg-cyan-950/20 border border-cyan-500/30 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 shrink-0">
              <Handshake className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-cyan-200">Shipped rule</h2>
              <p className="text-xs text-cyan-300/80 leading-relaxed">
                Staff authorize the reseller. The partner then mints keys in the office. The HTTP API
                hashes the presented secret and looks up an active key bound to that reseller. Public
                notes on this page stay on shipped routes. Secrets and internal hostnames stay off
                this manual. Compliance wording is ISO 27001-aligned. Payments use PCI-DSS compliant payment processing via Razorpay.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Partner path before the first API call
            </h2>
            <ol className="space-y-3 text-sm text-text-secondary-v4 list-decimal list-inside">
              {PATH_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              What the partner HTTP API actually exposes
            </h2>
            <p className="text-sm text-text-secondary-v4 leading-relaxed">
              The public partner surface is /api/v1/reseller. Session office reads stay on GET
              /api/reseller/console after sign-in. Catalog prices on the snapshot come from the plan
              registry. Empty customer and order lists stay empty.
            </p>
            <pre className="p-4 rounded-2xl bg-ink-surface border border-hairline text-xs font-mono text-cyan-300 overflow-x-auto leading-relaxed">
{`GET /api/v1/reseller
Authorization: Bearer <reseller_api_key>
# or x-api-key: <reseller_api_key>

POST /api/v1/reseller
Authorization: Bearer <reseller_api_key>
Idempotency-Key: <8-128 chars>
Content-Type: application/json`}
            </pre>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <PanelCard className="space-y-3">
                <KeyRound className="w-6 h-6 text-signal" />
                <h3 className="text-base font-bold text-text-primary-v4">Hashed keys</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  Mint keys on /portal/reseller/. The secret is shown once. The store keeps a hash
                  and a prefix. Revoke a compromised key on the same tab. An inactive key or an
                  inactive reseller returns unauthorized or reseller_inactive.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <Users className="w-6 h-6 text-cyan-400" />
                <h3 className="text-base font-bold text-text-primary-v4">Linked portal users</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  link_customer requires an email that already belongs to a portal user. invite
                  stores a one-time token for that email. This manual does not publish a customer
                  invite-accept URL. order_create still needs a linked existing user.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <Receipt className="w-6 h-6 text-amber-300" />
                <h3 className="text-base font-bold text-text-primary-v4">List-price orders</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  order_create writes a hosting order with reseller_id. Amounts come from the plan
                  registry plus the buyer billing country tax profile. Settlement stays INR. Default
                  path is pending_payment until the customer pays on VaultHost. Fulfillment waits
                  for atomic claim after payment.
                </p>
              </PanelCard>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">POST actions</h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <PanelCard className="space-y-3">
                <h3 className="text-base font-bold text-text-primary-v4">invite</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  Body needs action invite and a valid email. The response includes inviteId,
                  expiresAt, and a one-time token. Share that token securely. Linking for
                  order_create still uses an existing portal user.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <h3 className="text-base font-bold text-text-primary-v4">link_customer</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  Body needs action link_customer and the customer email. The email must already be
                  a portal user. A reseller cannot link their own login as a customer. Success
                  writes the reseller_customers row.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <h3 className="text-base font-bold text-text-primary-v4">order_create</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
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

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Key kinds, scopes, and spend caps
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {KEY_KINDS.map((item) => (
                <PanelCard key={item.title} className="space-y-3">
                  <h3 className="text-base font-bold text-text-primary-v4 font-mono">{item.title}</h3>
                  <p className="text-xs text-text-secondary-v4 leading-relaxed">{item.detail}</p>
                </PanelCard>
              ))}
            </div>
            <PanelCard className="space-y-3">
              <h3 className="text-base font-bold text-text-primary-v4">Spend caps on order_create</h3>
              <p className="text-xs text-text-secondary-v4 leading-relaxed">
                A key may carry max_order_paise and daily_spend_cap_paise. The pre-check estimates
                registry price plus the buyer billing country tax profile. Settlement stays INR. An
                order over the per-order cap, or a daily total that would exceed the daily cap,
                returns spend_cap_exceeded. Daily used increments after a successful create. Caps
                left empty stay unlimited on that key.
              </p>
            </PanelCard>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Idempotency-Key on mutations
            </h2>
            <ul className="space-y-2 text-sm text-text-secondary-v4">
              <li>POST requires Idempotency-Key with 8 to 128 characters. A missing or short key returns 400.</li>
              <li>The same key with the same body replays the stored response for 24 hours.</li>
              <li>The same key with a different body returns 409 idempotency_conflict.</li>
              <li>Use a new key for each distinct invite, link, or order. Retry the same key after a network drop.</li>
            </ul>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">
              Storefront, checkout, and webhooks
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <PanelCard className="space-y-3">
                <Store className="w-6 h-6 text-signal" />
                <h3 className="text-base font-bold text-text-primary-v4">List-price storefront</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  After staff authorize, a reseller may publish /r/[slug]. The public payload is
                  company name, brand kit, and registry list prices. Checkout stays on VaultHost so
                  GST invoices stay intact. A slug is branded inventory on this platform.
                </p>
              </PanelCard>
              <PanelCard className="space-y-3">
                <ShieldCheck className="w-6 h-6 text-cyan-400" />
                <h3 className="text-base font-bold text-text-primary-v4">HMAC webhooks</h3>
                <p className="text-xs text-text-secondary-v4 leading-relaxed">
                  Register https endpoints on the office. Deliveries send X-VaultHost-Event,
                  X-VaultHost-Timestamp, X-VaultHost-Signature as sha256 HMAC of timestamp plus raw
                  body, and X-VaultHost-Delivery. Verify with the secret shown once at create.
                </p>
              </PanelCard>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="v4-display text-2xl font-bold text-text-primary-v4">HTTP limits callers should expect</h2>
            <div className="rounded-2xl bg-ink-surface border border-hairline overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-ink-surface-2 border-b border-hairline text-text-muted-v4 uppercase">
                  <tr>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">When it happens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline text-text-secondary-v4">
                  <tr>
                    <td className="px-4 py-3 font-bold text-text-primary-v4">401</td>
                    <td className="px-4 py-3">Missing, unknown, or inactive reseller API key.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-text-primary-v4">403</td>
                    <td className="px-4 py-3">
                      Inactive reseller, missing key scope, or customer not linked to this reseller.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-text-primary-v4">400</td>
                    <td className="px-4 py-3">
                      Missing Idempotency-Key, unknown action, invalid plan, or missing customer identity.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-text-primary-v4">409</td>
                    <td className="px-4 py-3">Idempotency-Key reused with a different JSON body.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-text-primary-v4">402</td>
                    <td className="px-4 py-3">use_credit requested and remaining wholesale credit is too small.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-3 font-bold text-text-primary-v4">429</td>
                    <td className="px-4 py-3">order_create would exceed max_order_paise or daily_spend_cap_paise.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-text-muted-v4">
              Public error bodies stay generic. They do not print internal hostnames, stack traces, or
              key hashes.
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
              <li>Buying reseller-hosting-starter does not mint keys or open the office.</li>
              <li>This page does not publish a commission rate, a partner count, or a wholesale discount table.</li>
              <li>Custom-domain storefront and merchant-of-record checkout are unpublished.</li>
              <li>Automatic bank transfer is unpublished. Staff record GST and TDS payouts.</li>
              <li>Per-SKU wholesale price overrides are unpublished. List prices stay on the registry.</li>
              <li>This manual covers reseller HTTP keys and orders. A third-party tool packaging program is unpublished here.</li>
              <li>Session console CSV export is GET /api/reseller/console after sign-in. That path is separate from /api/v1/reseller.</li>
            </ul>
          </PanelCard>

          <div className="flex flex-wrap gap-4">
            <Link href="/partners/" className="inline-flex items-center gap-2 text-sm text-signal">
              Apply as a partner <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/reseller/" className="inline-flex items-center gap-2 text-sm text-signal">
              Reseller landing <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/vaulthost/partner-api/" className="inline-flex items-center gap-2 text-sm text-signal">
              Partner API landing <ArrowRight className="h-4 w-4" />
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

          <p className="text-sm text-text-muted-v4">
            Local engineering support: {CONTACT.email.support} · {CONTACT.phone.primary} ·{' '}
            {CONTACT.phone.secondary}
          </p>
        </div>
      </section>
    </div>
  );
}
