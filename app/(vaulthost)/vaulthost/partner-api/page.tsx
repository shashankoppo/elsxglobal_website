import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata, buildBreadcrumbJsonLd } from '@/lib/metadata';
import { JsonLd } from '@/components/seo/JsonLd';

export const metadata: Metadata = buildMetadata({
  title: 'Partner API — reseller orders, keys, webhooks',
  description:
    'VaultHost partner control plane: Bearer API keys, Idempotency-Key mutations, order_create with optional wholesale credit, HMAC webhooks, dual-track ledger.',
  path: '/vaulthost/partner-api',
  keywords: ['VaultHost partner API', 'reseller API', 'hosting webhooks India'],
});

export default function PartnerApiPage() {
  return (
    <main className="v4-page bg-ink text-text-primary-v4">
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'VaultHost', path: '/vaulthost' },
          { name: 'Partner API', path: '/vaulthost/partner-api' },
        ])}
      />
      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-16 md:py-24 space-y-10">
        <header className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-signal">Developers</p>
          <h1 className="v4-display text-3xl md:text-5xl">Partner API</h1>
          <p className="text-text-secondary-v4 text-lg">
            Industry-grade reseller surface: scoped keys, spend caps, idempotent mutations, credit drawdown, and
            HMAC-signed webhooks. Prices always come from the plan registry.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Base</h2>
          <pre className="rounded-lg border border-hairline bg-ink-surface p-4 text-xs overflow-x-auto">{`POST /api/v1/reseller
Authorization: Bearer <reseller_api_key>
Idempotency-Key: <uuid>
Content-Type: application/json`}</pre>
          <p className="text-sm text-text-secondary-v4">
            Mint keys in{' '}
            <Link href="/portal/reseller" className="text-signal">
              Portal → Reseller → API keys
            </Link>{' '}
            (kinds: read / provision / billing).
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Actions</h2>
          <ul className="text-sm text-text-secondary-v4 space-y-2 list-disc pl-5">
            <li>
              <code className="text-text-primary-v4">invite</code> — create customer invite token
            </li>
            <li>
              <code className="text-text-primary-v4">link_customer</code> — link existing portal email
            </li>
            <li>
              <code className="text-text-primary-v4">order_create</code> — create hosting_orders with{' '}
              <code className="text-text-primary-v4">reseller_id</code>; optional{' '}
              <code className="text-text-primary-v4">use_credit: true</code> when settlement_mode is{' '}
              <code className="text-text-primary-v4">wholesale_invoice</code>
            </li>
          </ul>
          <pre className="rounded-lg border border-hairline bg-ink-surface p-4 text-xs overflow-x-auto">{`{
  "action": "order_create",
  "plan_id": "vps-standard",
  "billing_cycle": "monthly",
  "customer_email": "client@example.com",
  "use_credit": false
}`}</pre>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Webhooks</h2>
          <p className="text-sm text-text-secondary-v4">
            Register HTTPS URLs under Portal → Reseller → Webhooks. Events:{' '}
            <code className="text-text-primary-v4">order.created</code>,{' '}
            <code className="text-text-primary-v4">order.paid</code>,{' '}
            <code className="text-text-primary-v4">payout.recorded</code>,{' '}
            <code className="text-text-primary-v4">customer.linked</code>.
          </p>
          <pre className="rounded-lg border border-hairline bg-ink-surface p-4 text-xs overflow-x-auto">{`X-VaultHost-Event: order.paid
X-VaultHost-Timestamp: <unix>
X-VaultHost-Signature: sha256=<hmac_hex>
X-VaultHost-Delivery: <uuid>

Verify: HMAC_SHA256(secret, "{timestamp}.{raw_body}")`}</pre>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Statements</h2>
          <p className="text-sm text-text-secondary-v4">
            Session console exports:{' '}
            <code className="text-text-primary-v4">GET /api/reseller/console?export=statement</code> (CSV) or{' '}
            <code className="text-text-primary-v4">&format=json</code>. Staff still record payouts with GST/TDS/UTR —
            no simulated bank rail.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Not claimed yet</h2>
          <ul className="text-sm text-text-secondary-v4 space-y-1 list-disc pl-5">
            <li>White-label custom domain / merchant-of-record checkout</li>
            <li>Automatic bank transfers (UTR is staff-recorded)</li>
            <li>Per-SKU wholesale price overrides (registry SSOT)</li>
          </ul>
        </section>

        <footer className="pt-6 border-t border-hairline flex flex-wrap gap-4 text-sm">
          <Link href="/portal/reseller" className="text-signal font-semibold">
            Open reseller console
          </Link>
          <Link href="/api/openapi" className="text-text-muted-v4 hover:text-signal">
            OpenAPI
          </Link>
          <Link href="/blog/reseller-dual-track-ledger" className="text-text-muted-v4 hover:text-signal">
            Ledger article
          </Link>
        </footer>
      </article>
    </main>
  );
}
