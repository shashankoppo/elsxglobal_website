'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandChromePreview } from '@/components/portal/BrandChromePreview';
import { LicenseStrip } from '@/components/console/LicenseStrip';
import { ConsoleStatStrip } from '@/components/console/ConsoleKit';
import { ResellerWebsiteDesk } from '@/components/reseller/ResellerWebsiteDesk';
import { defaultResellerSiteConfig } from '@/lib/modules/reseller/site';
import { presentResellerDomain } from '@/lib/modules/reseller/domain-desk';
import { RESELLER_CONSOLE_TABS, isResellerConsoleTab } from '@/lib/modules/reseller/console-nav';
import {
  classifyResellerConsoleResponse,
  newResellerIdempotencyKey,
  readResellerApiError,
} from '@/lib/modules/reseller/console-session';
import { formatInrFromPaise, presentResellerBuyerTax } from '@/lib/modules/reseller/tax-presentation';
import { publishedBrowserOrigin } from '@/lib/platform/publicSite';
import type {
  ResellerConsoleGate,
  ResellerConsoleSnapshot,
  ResellerConsoleTab,
} from '@/lib/modules/reseller/types';
import { RESELLER_ORDER_LOCATIONS, RESELLER_ORDER_OS } from '@/lib/modules/reseller/order-options';

export type ResellerTab = ResellerConsoleTab;

type Tab = ResellerConsoleTab;
type Snap = ResellerConsoleSnapshot;

const TABS = RESELLER_CONSOLE_TABS.map((item) => ({ id: item.tab, label: item.label }));
const RESELLER_CONSOLE_API = '/api/reseller/console/';

function previewStorefrontSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function ResellerConsole({ office = false }: { office?: boolean }) {
  const searchParams = useSearchParams();
  const tabFromQuery = searchParams.get('tab') || '';
  const [tab, setTab] = useState<Tab>(isResellerConsoleTab(tabFromQuery) ? tabFromQuery : 'overview');
  const [snap, setSnap] = useState<Snap | null | undefined>(undefined);
  const [gate, setGate] = useState<ResellerConsoleGate>('loading');
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState<'ok' | 'error'>('ok');
  const [email, setEmail] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [keyName, setKeyName] = useState('Partner API');
  const [keyKind, setKeyKind] = useState<'read' | 'provision' | 'billing'>('read');
  const [maxOrderInr, setMaxOrderInr] = useState('');
  const [dailyCapInr, setDailyCapInr] = useState('');
  const [mintedKey, setMintedKey] = useState('');
  const [orderPlanId, setOrderPlanId] = useState('');
  const [orderCycle, setOrderCycle] = useState<'monthly' | 'annual'>('monthly');
  const [orderCustomerId, setOrderCustomerId] = useState('');
  const [orderDomain, setOrderDomain] = useState('');
  const [orderLocation, setOrderLocation] = useState('pune');
  const [orderOs, setOrderOs] = useState('ubuntu-22.04');
  const [orderBillingCountry, setOrderBillingCountry] = useState('IN');
  const [orderBuyerGstin, setOrderBuyerGstin] = useState('');
  const [useCredit, setUseCredit] = useState(false);
  const [brandForm, setBrandForm] = useState({
    brand_logo_url: '',
    brand_support_email: '',
    brand_primary_color: '#0ea5e9',
    brand_tagline: '',
    brand_website_url: '',
  });
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecretOnce, setWebhookSecretOnce] = useState('');
  const [slugDraft, setSlugDraft] = useState('');
  const [downloads, setDownloads] = useState<Array<{ id: string; name: string; href: string; description: string }>>([]);
  const [downloadsError, setDownloadsError] = useState('');
  const [syncNote, setSyncNote] = useState('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [orderQuery, setOrderQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [serviceQuery, setServiceQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogFamily, setCatalogFamily] = useState('all');
  const [inviteAcceptPath, setInviteAcceptPath] = useState('');
  const [ledgerQuery, setLedgerQuery] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch(RESELLER_CONSOLE_API, { credentials: 'include', cache: 'no-store' });
      const json = (await res.json().catch(() => null)) as Partial<Snap> | { error?: string } | null;
      const classified = classifyResellerConsoleResponse({ status: res.status, body: json });
      setGate(classified.gate);
      setSnap(classified.snapshot);
    } catch {
      setGate('error');
      setSnap(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isResellerConsoleTab(tabFromQuery)) setTab(tabFromQuery);
  }, [tabFromQuery]);

  useEffect(() => {
    if (snap?.storefront?.slug) setSlugDraft(snap.storefront.slug);
  }, [snap?.storefront?.slug]);

  useEffect(() => {
    if (tab !== 'downloads' && tab !== 'modules') return;
    setDownloadsError('');
    fetch('/api/downloads')
      .then(async (r) => {
        const json = await r.json().catch(() => null);
        if (!r.ok) {
          setDownloads([]);
          setDownloadsError(String(json?.error || json?.detail || `Downloads failed (HTTP ${r.status}).`));
          return;
        }
        setDownloads(json?.data?.artifacts || []);
      })
      .catch(() => {
        setDownloads([]);
        setDownloadsError('Downloads could not be loaded. Retry from Sync.');
      });
  }, [tab]);

  useEffect(() => {
    if (!snap?.brand) return;
    setBrandForm({
      brand_logo_url: snap.brand.brand_logo_url || '',
      brand_support_email: snap.brand.brand_support_email || '',
      brand_primary_color: snap.brand.brand_primary_color || '#0ea5e9',
      brand_tagline: snap.brand.brand_tagline || '',
      brand_website_url: snap.brand.brand_website_url || '',
    });
  }, [snap?.brand]);

  async function post(body: Record<string, unknown>): Promise<any> /* reseller console JSON is action-shaped */ {
    setMsg('');
    setMsgTone('ok');
    try {
      const res = await fetch(RESELLER_CONSOLE_API, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': newResellerIdempotencyKey(),
        },
        body: JSON.stringify(body),
      });
      const raw = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      } catch {
        json = {};
      }
      if (!res.ok) {
        setMsgTone('error');
        setMsg(readResellerApiError(res.status, raw));
        return null;
      }
      return json;
    } catch {
      setMsgTone('error');
      setMsg('The console could not reach the server. Check the connection and retry.');
      return null;
    }
  }

  const siteConfig = useMemo(
    () =>
      snap?.site?.config ||
      defaultResellerSiteConfig({
        companyName: snap?.reseller?.company_name || 'Reseller',
        tagline: snap?.reseller?.brand_tagline,
      }),
    [snap?.site?.config, snap?.reseller?.company_name, snap?.reseller?.brand_tagline],
  );
  const siteDomain = useMemo(
    () =>
      snap?.site?.domain ||
      presentResellerDomain({ customDomain: null, domainStatus: 'none', domainVerifyToken: null }),
    [snap?.site?.domain],
  );

  if (gate === 'loading' || snap === undefined) {
    return <p className="text-sm text-muted-foreground">Loading reseller office…</p>;
  }

  if (gate === 'unauthorized') {
    return (
      <div className="max-w-xl space-y-3">
        <h1 className="text-2xl font-semibold">{office ? 'Reseller office' : 'Reseller console'}</h1>
        <p className="text-sm text-muted-foreground">Sign in with the portal account that staff authorized as a reseller.</p>
        <Link href="/portal/login/?redirect=/reseller/" className="text-sm text-signal">
          Sign in
        </Link>
      </div>
    );
  }

  if (gate === 'error') {
    return (
      <div className="max-w-xl space-y-3">
        <h1 className="text-2xl font-semibold">{office ? 'Reseller office' : 'Reseller console'}</h1>
        <p className="text-sm text-muted-foreground">The office snapshot could not be loaded. Retry, or contact support if this continues.</p>
        <button type="button" onClick={() => load()} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          Retry
        </button>
      </div>
    );
  }

  if (gate === 'not_reseller' || !snap?.reseller) {
    return (
      <div className="max-w-xl space-y-3">
        <h1 className="text-2xl font-semibold">{office ? 'Reseller office' : 'Reseller console'}</h1>
        <p className="text-sm text-muted-foreground">
          This login is not an authorized reseller. Apply under Partner programs, then a master admin must authorize the
          account in Billing. Buying reseller-hosting-starter does not open this office.
        </p>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/portal/partners" className="text-signal">
            Partner programs
          </Link>
          <Link href="/vaulthost/kb/reseller-console-guide" className="text-signal">
            Reseller KB guide
          </Link>
        </div>
      </div>
    );
  }

  const r = snap.reseller;
  const blocked = gate === 'blocked' || Boolean(snap.blocked);
  const inr = formatInrFromPaise;
  const commerce = snap.commerce;
  const orderTax = presentResellerBuyerTax({
    billingCountry: orderBillingCountry.trim().toUpperCase() || 'IN',
    buyerGstin: orderBillingCountry.trim().toUpperCase() === 'IN' ? orderBuyerGstin.trim() : '',
  });

  return (
    <div className="max-w-6xl space-y-5">
      <header className="console-header">
        <div>
        <h1>{r.company_name}</h1>
        <p>
          {r.status} · margin {r.margin_percent}% · {r.settlement_mode || 'commission_payout'} ·{' '}
          {commerce?.taxIdentityLabel || 'Tax identity'} {commerce?.taxIdentity || r.gst_number || r.tax_id || 'missing'} ·{' '}
          {commerce?.settlementCurrency || 'INR'} via {commerce?.settlementRail || 'Razorpay'}
        </p>
        {commerce && (
          <div className="rounded border border-border bg-muted/20 p-3 text-xs text-muted-foreground space-y-1">
            <p className="text-foreground font-medium">Currency and tax limits</p>
            <p>
              Jurisdiction {commerce.jurisdiction}. {commerce.invoiceNote}
            </p>
            <ul className="list-disc pl-4 space-y-0.5">
              {commerce.limits.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        <LicenseStrip
          license={
            r.license
              ? {
                  product: 'Reseller panel',
                  status: r.license.status,
                  tier: r.license.tier,
                  expiresAt: r.license.expires_at,
                  allowed: r.license.allowed,
                }
              : null
          }
        />
        {String(r.license?.tier || 'starter') === 'starter' ? (
          <p className="text-sm text-muted-foreground">
            Starter licenses cap customers and API keys and do not include webhooks or custom domains.{' '}
            <Link href="/vaulthost/checkout?plan=reseller-panel-license-pro&billing=monthly" className="text-signal underline">
              Upgrade to Pro
            </Link>
            {' · '}
            <Link href="/vaulthost/checkout?plan=reseller-panel-license-business&billing=monthly" className="text-signal underline">
              Upgrade to Business
            </Link>
          </p>
        ) : null}
        <p className="text-sm flex flex-wrap gap-3">
          {!office && (
            <Link href="/reseller/" className="text-signal">
              Open reseller office
            </Link>
          )}
          {snap.storefront?.href && (
            <Link href={snap.storefront.href} className="text-signal">
              Public storefront {snap.storefront.href}
            </Link>
          )}
          <Link href="/portal/" className="text-signal">
            Customer portal
          </Link>
        </p>
        </div>
      </header>

      {blocked && (
        <p className="text-sm text-amber-400">Account not active — mutations are closed until staff reactivate.</p>
      )}
      {msg && (
        <p
          className={`rounded-md border px-3 py-2 text-sm ${
            msgTone === 'error'
              ? 'border-red-500/30 bg-red-500/10 text-red-400'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
          }`}
          role="status"
        >
          {msg}
        </p>
      )}
      {inviteToken && (
        <div className="text-xs break-all rounded border border-border bg-muted/30 p-2 space-y-1">
          <p>Share this accept link with the invited email. The token is shown once.</p>
          {inviteAcceptPath && (
            <p>
              Accept path:{' '}
              <Link href={inviteAcceptPath} className="text-signal font-mono">
                {inviteAcceptPath}
              </Link>
            </p>
          )}
          <p className="font-mono">Invite token: {inviteToken}</p>
        </div>
      )}
      {mintedKey && (
        <p className="text-xs break-all rounded border border-amber-500/40 bg-amber-500/10 p-2">
          New API key (copy once): {mintedKey}
        </p>
      )}

      {!office && (
        <nav className="flex flex-wrap gap-1 border-b border-border pb-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded px-3 py-1.5 text-sm ${
                tab === t.id ? 'bg-signal text-black font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      )}

      {tab === 'overview' && (
        <section className="space-y-4">
          <ConsoleStatStrip
            items={[
              { label: 'Customers', value: snap.kpis?.linkedCustomers ?? 0 },
              { label: 'Paid-like orders', value: snap.kpis?.ordersAttributedPaid ?? 0 },
              { label: 'Active services', value: snap.kpis?.servicesActive ?? 0 },
              { label: 'Commission', value: inr(snap.kpis?.commissionPayablePaise ?? r.commission_payable_paise ?? 0), tone: 'signal' },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Commission payable</p>
              <p className="text-2xl font-semibold mt-1">{inr(snap.kpis?.commissionPayablePaise ?? r.commission_payable_paise ?? 0)}</p>
              <p className="text-xs text-muted-foreground mt-1">Ledger liability to you</p>
            </div>
            <div className="rounded border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Attributed revenue (paid-like)</p>
              <p className="text-2xl font-semibold mt-1">{inr(snap.kpis?.attributedRevenuePaise ?? 0)}</p>
              <p className="text-xs text-muted-foreground mt-1">
                Est. margin cut {inr(snap.kpis?.estimatedCommissionPaise ?? 0)} @ {r.margin_percent}%
              </p>
            </div>
            <div className="rounded border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Credit utilization</p>
              <p className="text-2xl font-semibold mt-1">{snap.kpis?.creditUtilizationPct ?? 0}%</p>
              <p className="text-xs text-muted-foreground mt-1">
                {inr(r.credit_used_paise ?? 0)} / {inr(r.credit_limit_paise)}. Staff record wholesale repayments. No bank auto-debit.
              </p>
            </div>
            <div className="rounded border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Order funnel</p>
              <p className="text-2xl font-semibold mt-1">
                {snap.kpis?.ordersAttributedPaid ?? 0}
                <span className="text-base font-normal text-muted-foreground">
                  {' '}
                  / {snap.kpis?.ordersTotal ?? 0}
                </span>
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Paid-like · {snap.kpis?.ordersPendingPayment ?? 0} awaiting payment
              </p>
            </div>
            <div className="rounded border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Active services</p>
              <p className="text-2xl font-semibold mt-1">{snap.kpis?.servicesActive ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {snap.kpis?.linkedCustomers ?? 0} customers · {snap.kpis?.activeApiKeys ?? 0} API keys
              </p>
            </div>
            <div className="rounded border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Payouts recorded</p>
              <p className="text-2xl font-semibold mt-1">{snap.kpis?.payoutsRecorded ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1">Staff UTR/GST/TDS — not auto bank rail</p>
            </div>
          </div>
          <ul className="text-sm text-muted-foreground space-y-1">
            <li>
              Place orders under <strong className="text-foreground font-medium">Orders</strong> for linked customers;
              they pay via Razorpay from Billing. Commission accrues after atomic claim.
            </li>
            <li>
              Invite a customer, then they accept at <code className="text-foreground">/portal/reseller-invite/</code>.
              Linking an existing portal email still works.
            </li>
            <li>
              Partner API: <code className="text-foreground">POST /api/v1/reseller</code> action{' '}
              <code className="text-foreground">order_create</code> + <code className="text-foreground">Idempotency-Key</code>
            </li>
            <li>
              Docs:{' '}
              <Link href="/blog/reseller-dual-track-ledger" className="text-signal">
                Dual-track ledger
              </Link>{' '}
              ·{' '}
              <Link href="/vaulthost/kb/reseller-console-guide" className="text-signal">
                KB guide
              </Link>
            </li>
          </ul>
          <div className="rounded border border-border p-4 space-y-3">
            <h2 className="text-sm font-medium">Analytics from this office snapshot</h2>
            <p className="text-xs text-muted-foreground">Counts come from attributed orders and services on this reseller. Empty stays empty.</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              {Object.entries(
                (snap.orders || []).reduce<Record<string, number>>((acc, order) => {
                  const status = String(order.status || 'unknown');
                  acc[status] = (acc[status] || 0) + 1;
                  return acc;
                }, {})
              ).map(([status, count]) => (
                <button
                  key={status}
                  type="button"
                  className="rounded border border-border px-3 py-2 text-left"
                  onClick={() => {
                    setOrderStatusFilter(status);
                    setTab('orders');
                  }}
                >
                  <span className="block text-xs text-muted-foreground">{status}</span>
                  <span className="text-lg font-semibold">{count}</span>
                </button>
              ))}
              {!(snap.orders || []).length ? <p className="text-xs text-muted-foreground">No attributed orders yet.</p> : null}
            </div>
          </div>
          {(snap.kpis?.ordersPendingPayment ?? 0) > 0 && (
            <div className="rounded border border-amber-500/30 p-3 space-y-2">
              <h2 className="text-sm font-medium">Awaiting customer payment</h2>
              <ul className="text-xs space-y-1">
                {(snap.orders || [])
                  .filter((o) => ['pending', 'pending_payment', 'payment_cancelled', 'payment_failed', 'processing'].includes(String(o.status).toLowerCase()))
                  .map((o) => (
                    <li key={o.id}>
                      {o.plan_name || 'Plan'} · ₹{Number(o.total || 0).toLocaleString('en-IN')} ·{' '}
                      <button
                        type="button"
                        className="underline text-signal"
                        onClick={() => {
                          setSelectedOrderId(o.id);
                          setTab('orders');
                        }}
                      >
                        Open order
                      </button>
                    </li>
                  ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                The linked customer signs in and pays from{' '}
                <Link href="/portal/billing/" className="text-signal">
                  Billing
                </Link>
                . Creating a new checkout would duplicate the order.
              </p>
            </div>
          )}
        </section>
      )}

      {tab === 'customers' && (
        <section className="space-y-4">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const json = await post({ action: 'link_customer', email });
              if (json) {
                setMsg('Customer linked');
                setEmail('');
                load();
              }
            }}
          >
            <input
              type="email"
              required
              disabled={blocked}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Existing portal email"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
            />
            <button type="submit" disabled={blocked} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">
              Link customer
            </button>
          </form>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const json = await post({ action: 'invite', email: inviteEmail });
              if (json) {
                setInviteEmail('');
                setInviteToken(json.token || '');
                setInviteAcceptPath(json.acceptPath || '');
                setMsg(json.message || 'Invite created');
                load();
              }
            }}
          >
            <input
              type="email"
              required
              disabled={blocked}
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Invite email"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
            />
            <button type="submit" disabled={blocked} className="rounded border border-border px-3 py-2 text-sm disabled:opacity-50">
              Create invite
            </button>
          </form>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium">Linked</h3>
              <input
                value={customerQuery}
                onChange={(e) => setCustomerQuery(e.target.value)}
                placeholder="Search email or id"
                className="rounded border border-border bg-background px-3 py-1.5 text-sm"
              />
            </div>
            <ul className="text-sm space-y-1">
              {(snap.customers || [])
                .filter((c) => {
                  const hay = `${c.email || ''} ${c.customer_user_id}`.toLowerCase();
                  return hay.includes(customerQuery.trim().toLowerCase());
                })
                .map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground border-b border-border/40 pb-2">
                  <button
                    type="button"
                    className="text-foreground underline"
                    onClick={() => setSelectedCustomerId(c.customer_user_id)}
                  >
                    {c.email || 'email pending'}
                  </button>
                  <span className="font-mono">{c.customer_user_id.slice(0, 8)}…</span>
                  <span>{new Date(c.created_at).toLocaleDateString('en-IN')}</span>
                  <button
                    type="button"
                    disabled={blocked}
                    className="text-red-400 underline disabled:opacity-50"
                    onClick={async () => {
                      if (!window.confirm(`Unlink ${c.email || c.customer_user_id}? Existing orders stay attributed.`)) return;
                      const json = await post({ action: 'unlink_customer', customerUserId: c.customer_user_id });
                      if (json) {
                        setMsg('Customer unlinked. Existing orders stay attributed.');
                        if (selectedCustomerId === c.customer_user_id) setSelectedCustomerId('');
                        load();
                      }
                    }}
                  >
                    Unlink
                  </button>
                </li>
              ))}
              {!snap.customers?.length && <li className="text-muted-foreground">None yet.</li>}
            </ul>
            {selectedCustomerId && (
              <div className="rounded border border-border p-3 space-y-2">
                <div className="flex justify-between gap-2">
                  <h4 className="text-sm font-medium">Customer 360</h4>
                  <button type="button" className="text-xs underline" onClick={() => setSelectedCustomerId('')}>
                    Close
                  </button>
                </div>
                <p className="text-xs text-muted-foreground font-mono">{selectedCustomerId}</p>
                <p className="text-xs">
                  Orders:{' '}
                  {(snap.orders || []).filter((o) => o.user_id === selectedCustomerId).length} · Services:{' '}
                  {(snap.services || []).filter((s) => s.user_id === selectedCustomerId).length}
                </p>
                <ul className="text-xs space-y-1">
                  {(snap.orders || [])
                    .filter((o) => o.user_id === selectedCustomerId)
                    .map((o) => (
                      <li key={o.id}>
                        <button
                          type="button"
                          className="underline"
                          onClick={() => {
                            setSelectedOrderId(o.id);
                            setTab('orders');
                          }}
                        >
                          {o.plan_name || 'Plan'}
                        </button>{' '}
                        · {o.status} · ₹{Number(o.total || 0).toLocaleString('en-IN')}
                        {['pending', 'pending_payment', 'payment_cancelled', 'payment_failed', 'processing'].includes(String(o.status).toLowerCase())
                          ? ' · customer pays from Billing'
                          : ''}
                      </li>
                    ))}
                  {(snap.services || [])
                    .filter((s) => s.user_id === selectedCustomerId)
                    .map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          className="underline"
                          onClick={() => {
                            setSelectedServiceId(s.id);
                            setTab('services');
                          }}
                        >
                          {s.plan_name || 'Service'}
                        </button>{' '}
                        · {s.status} · {s.hostname || 'no hostname'}
                      </li>
                    ))}
                </ul>
                <button
                  type="button"
                  className="text-xs text-signal underline"
                  onClick={() => {
                    setOrderCustomerId(selectedCustomerId);
                    setTab('orders');
                  }}
                >
                  Place an order for this customer
                </button>
              </div>
            )}
          </div>
          <div>
            <h3 className="text-sm font-medium mb-2">Invites</h3>
            <ul className="text-sm space-y-1">
              {(snap.invites || []).map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>
                    {i.email} · expires {new Date(i.expires_at).toLocaleString('en-IN')}
                    {i.accepted_user_id ? ' · accepted' : ' · waiting for accept'}
                  </span>
                  {!i.accepted_user_id && (
                    <>
                      <button
                        type="button"
                        disabled={blocked}
                        className="underline disabled:opacity-50"
                        onClick={async () => {
                          const json = await post({ action: 'invite', email: i.email });
                          if (json) {
                            setInviteToken(json.token || '');
                            setInviteAcceptPath(json.acceptPath || '');
                            setMsg(json.message || 'Invite resent');
                            load();
                          }
                        }}
                      >
                        Resend
                      </button>
                      <button
                        type="button"
                        disabled={blocked}
                        className="text-red-400 underline disabled:opacity-50"
                        onClick={async () => {
                          if (!window.confirm(`Revoke the invite for ${i.email}? The old accept link stops working.`)) return;
                          const json = await post({ action: 'revoke_invite', inviteId: i.id });
                          if (json) {
                            setMsg('Invite revoked');
                            load();
                          }
                        }}
                      >
                        Revoke
                      </button>
                    </>
                  )}
                </li>
              ))}
              {!snap.invites?.length && <li className="text-muted-foreground">No open invites.</li>}
            </ul>
          </div>
        </section>
      )}

      {tab === 'orders' && (
        <section className="space-y-6">
          <form
            className="grid gap-2 sm:grid-cols-2 rounded border border-border p-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (orderTax.gstinError) {
                setMsgTone('error');
                setMsg(orderTax.gstinError);
                return;
              }
              const json = await post({
                action: 'order_create',
                planId: orderPlanId,
                billingCycle: orderCycle,
                customerUserId: orderCustomerId,
                domain: orderDomain || undefined,
                location: orderLocation,
                os: orderOs,
                billingCountry: orderBillingCountry.trim().toUpperCase() || 'IN',
                buyerGstin: orderBillingCountry.trim().toUpperCase() === 'IN' ? orderBuyerGstin.trim() || undefined : undefined,
                useCredit,
              });
              if (json?.orderId) {
                setMsg(
                  json.paymentPath === 'wholesale_credit'
                    ? `Order ${String(json.orderId).slice(0, 8)}… credit-claimed (${json.status}). Total ₹${Number(json.totalInr || 0).toLocaleString('en-IN')}.`
                    : `Order ${String(json.orderId).slice(0, 8)}… created (${json.status}). Customer pays from portal Billing; total ₹${Number(json.totalInr || 0).toLocaleString('en-IN')}. Do not send them a new catalog checkout.`
                );
                setOrderDomain('');
                setSelectedOrderId(String(json.orderId));
                load();
              }
            }}
          >
            <h2 className="sm:col-span-2 text-sm font-semibold">Place order for linked customer</h2>
            <p className="sm:col-span-2 text-xs text-muted-foreground">
              Creates a real hosting_orders row with your reseller_id. Default: customer Razorpay. Wholesale credit
              drawdown requires settlement_mode wholesale_invoice. List prices from plan registry. Tax follows the
              buyer billing country, same as VaultHost checkout. Missing country uses India. Settlement stays INR.
            </p>
            <select
              required
              disabled={blocked}
              value={orderCustomerId}
              onChange={(e) => setOrderCustomerId(e.target.value)}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Customer…</option>
              {(snap.customers || []).map((c) => (
                <option key={c.id} value={c.customer_user_id}>
                  {c.email || c.customer_user_id.slice(0, 8)}
                </option>
              ))}
            </select>
            <select
              required
              disabled={blocked}
              value={orderPlanId}
              onChange={(e) => setOrderPlanId(e.target.value)}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Plan…</option>
              {(snap.catalog?.plans || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {inr(p.price_monthly_paise)}/mo
                </option>
              ))}
            </select>
            <select
              disabled={blocked}
              value={orderCycle}
              onChange={(e) => setOrderCycle(e.target.value as 'monthly' | 'annual')}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>
            <input
              disabled={blocked}
              value={orderDomain}
              onChange={(e) => setOrderDomain(e.target.value)}
              placeholder="Domain (optional)"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
            />
            <select
              disabled={blocked}
              value={orderLocation}
              onChange={(e) => setOrderLocation(e.target.value)}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              aria-label="Deploy location"
            >
              {RESELLER_ORDER_LOCATIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <select
              disabled={blocked}
              value={orderOs}
              onChange={(e) => setOrderOs(e.target.value)}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              aria-label="Operating system"
            >
              {RESELLER_ORDER_OS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <input
              disabled={blocked}
              value={orderBillingCountry}
              onChange={(e) => setOrderBillingCountry(e.target.value.toUpperCase().slice(0, 2))}
              placeholder="Buyer country (IN)"
              maxLength={2}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              aria-label="Buyer billing country"
            />
            {orderBillingCountry.trim().toUpperCase() === 'IN' && (
              <input
                disabled={blocked}
                value={orderBuyerGstin}
                onChange={(e) => setOrderBuyerGstin(e.target.value)}
                placeholder="Buyer GSTIN (optional)"
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                aria-label="Buyer GSTIN"
              />
            )}
            <p className="sm:col-span-2 text-xs text-muted-foreground">
              {orderTax.taxLineLabel}. {orderTax.invoiceNote} Settlement {orderTax.settlementCurrency}.
              {orderTax.gstinError ? ` ${orderTax.gstinError}` : ''}
            </p>
            <label className="sm:col-span-2 flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                disabled={blocked || r.settlement_mode !== 'wholesale_invoice'}
                checked={useCredit}
                onChange={(e) => setUseCredit(e.target.checked)}
              />
              Draw wholesale credit (only when settlement_mode is wholesale_invoice)
            </label>
            <button
              type="submit"
              disabled={blocked || !snap.customers?.length}
              className="sm:col-span-2 w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
            >
              Create order
            </button>
          </form>
          <div className="flex flex-wrap gap-2">
            <input
              value={orderQuery}
              onChange={(e) => setOrderQuery(e.target.value)}
              placeholder="Search plan, status, or order id"
              className="rounded border border-border bg-background px-3 py-1.5 text-sm"
            />
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="rounded border border-border bg-background px-3 py-1.5 text-sm"
            >
              <option value="all">All statuses</option>
              {Array.from(new Set((snap.orders || []).map((o) => String(o.status || 'unknown')))).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
          <ul className="text-sm space-y-2">
            {(snap.orders || [])
              .filter((o) => {
                const hay = `${o.plan_name || ''} ${o.status} ${o.id} ${o.user_id} ${o.user_email || ''} ${o.domain || ''}`.toLowerCase();
                const matchesStatus = orderStatusFilter === 'all' || String(o.status) === orderStatusFilter;
                return matchesStatus && hay.includes(orderQuery.trim().toLowerCase());
              })
              .map((o) => (
              <li key={o.id} className="border-b border-border/50 pb-2">
                <button
                  type="button"
                  className="font-medium underline"
                  onClick={() => setSelectedOrderId(o.id)}
                >
                  {o.plan_name || 'Plan'}
                </button>{' '}
                · {o.status} · ₹
                {Number(o.total || 0).toLocaleString('en-IN')} ·{' '}
                <span className="font-mono text-xs">{o.id.slice(0, 8)}</span>
                {o.user_email ? (
                  <span className="text-xs text-muted-foreground"> · {o.user_email}</span>
                ) : o.user_id ? (
                  <span className="font-mono text-xs text-muted-foreground"> · {o.user_id.slice(0, 8)}</span>
                ) : null}
              </li>
            ))}
            {!snap.orders?.length && <li className="text-muted-foreground">No attributed orders.</li>}
            {Boolean(snap.orders?.length) &&
              !(snap.orders || []).some((o) => {
                const hay = `${o.plan_name || ''} ${o.status} ${o.id} ${o.user_id} ${o.user_email || ''} ${o.domain || ''}`.toLowerCase();
                const matchesStatus = orderStatusFilter === 'all' || String(o.status) === orderStatusFilter;
                return matchesStatus && hay.includes(orderQuery.trim().toLowerCase());
              }) && <li className="text-muted-foreground">No orders match this filter.</li>}
          </ul>
          {selectedOrderId && (() => {
            const order = (snap.orders || []).find((o) => o.id === selectedOrderId);
            if (!order) return null;
            const pending = ['pending', 'pending_payment', 'payment_cancelled', 'payment_failed', 'processing'].includes(String(order.status).toLowerCase());
            const customer = (snap.customers || []).find((c) => c.customer_user_id === order.user_id);
            return (
              <div className="rounded border border-border p-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <h3 className="font-medium">Order detail</h3>
                  <button type="button" className="text-xs underline" onClick={() => setSelectedOrderId('')}>
                    Close
                  </button>
                </div>
                <p className="font-mono text-xs break-all">{order.id}</p>
                <p>
                  {order.plan_name || 'Plan'}
                  {order.plan_id ? ` · ${order.plan_id}` : ''} · {order.billing_cycle || 'cycle n/a'} · {order.status}
                </p>
                <p>₹{Number(order.total || 0).toLocaleString('en-IN')} {order.currency || 'INR'}</p>
                <p className="text-xs text-muted-foreground">
                  Customer {customer?.email || order.user_email || order.user_id}
                  {order.domain ? ` · ${order.domain}` : ''}
                  {' · '}
                  {new Date(order.created_at).toLocaleString('en-IN')}
                </p>
                {pending && (
                  <p className="text-xs text-muted-foreground">
                    Next step: ask {customer?.email || 'the linked customer'} to sign in and pay this existing order from{' '}
                    <Link href="/portal/billing/" className="text-signal">
                      Billing
                    </Link>
                    . This office cannot mark the order paid. A new catalog checkout would create a second order.
                  </p>
                )}
                {!pending && (
                  <p className="text-xs text-muted-foreground">
                    Fulfillment and credentials stay on the customer service desk after payment is claimed.
                  </p>
                )}
              </div>
            );
          })()}
        </section>
      )}

      {tab === 'services' && (
        <section className="space-y-3">
          <input
            value={serviceQuery}
            onChange={(e) => setServiceQuery(e.target.value)}
            placeholder="Search plan, hostname, status, or location"
            className="rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
          <ul className="text-sm space-y-2">
            {(snap.services || [])
              .filter((s) => {
                const hay = `${s.plan_name || ''} ${s.status} ${s.hostname || ''} ${s.location || ''} ${s.user_id || ''}`.toLowerCase();
                return hay.includes(serviceQuery.trim().toLowerCase());
              })
              .map((s) => (
              <li key={s.id} className="border-b border-border/50 pb-2">
                <button type="button" className="font-medium underline" onClick={() => setSelectedServiceId(s.id)}>
                  {s.plan_name || 'Service'}
                </button>{' '}
                · {s.status} · {s.hostname || 'no hostname'} · {s.location || '—'}
                {s.renewal_date ? ` · renews ${String(s.renewal_date).slice(0, 10)}` : ''}
              </li>
            ))}
            {!snap.services?.length && <li className="text-muted-foreground">No services in subtree.</li>}
          </ul>
          {selectedServiceId && (() => {
            const service = (snap.services || []).find((s) => s.id === selectedServiceId);
            if (!service) return null;
            const customer = (snap.customers || []).find((c) => c.customer_user_id === service.user_id);
            return (
              <div className="rounded border border-border p-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <h3 className="font-medium">Service detail</h3>
                  <button type="button" className="text-xs underline" onClick={() => setSelectedServiceId('')}>
                    Close
                  </button>
                </div>
                <p className="font-mono text-xs break-all">{service.id}</p>
                <p>
                  {service.plan_name || 'Service'} · {service.status}
                </p>
                <p className="text-xs text-muted-foreground">
                  {customer?.email || service.user_id || 'customer n/a'}
                  {service.hostname ? ` · ${service.hostname}` : ''}
                  {service.domain ? ` · ${service.domain}` : ''}
                  {service.location ? ` · ${service.location}` : ''}
                  {service.renewal_date ? ` · renews ${String(service.renewal_date).slice(0, 10)}` : ''}
                </p>
                {service.order_id && (
                  <button
                    type="button"
                    className="text-xs text-signal underline"
                    onClick={() => {
                      setSelectedOrderId(service.order_id || '');
                      setTab('orders');
                    }}
                  >
                    Open attributed order
                  </button>
                )}
                <p className="text-xs text-muted-foreground">
                  Credentials and console stay on the customer portal after staff delivery. This office does not impersonate
                  the customer login.
                </p>
              </div>
            );
          })()}
        </section>
      )}

      {tab === 'storefront' && (
        <section className="space-y-4 max-w-xl">
          <p className="text-sm text-muted-foreground">
            Public path slug for <code className="text-foreground">/r/[slug]</code>. Design the site itself under
            Website. List prices come from the plan registry. Checkout stays on VaultHost.
          </p>
          {snap.storefront?.href ? (
            <p className="text-sm">
              Live URL:{' '}
              <Link href={snap.storefront.href} className="text-signal font-mono">
                {snap.storefront.href}
              </Link>
            </p>
          ) : (
            <p className="text-sm text-amber-400">Storefront slug is assigned after the latest migration runs.</p>
          )}
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const json = await post({ action: 'save_storefront', slug: slugDraft });
              if (json?.slug) {
                setMsgTone('ok');
                setMsg(`Storefront saved at /r/${json.slug}/`);
                load();
              }
            }}
          >
            <input
              value={slugDraft}
              onChange={(e) => setSlugDraft(e.target.value)}
              disabled={blocked}
              placeholder="your-brand"
              className="flex-1 min-w-[180px] rounded border border-border bg-background px-3 py-2 text-sm font-mono"
            />
            {slugDraft.trim() ? (
              <p className="w-full text-xs text-muted-foreground">
                Saved path becomes <span className="font-mono text-foreground">/r/{previewStorefrontSlug(slugDraft) || '…'}/</span>
              </p>
            ) : null}
            <button
              type="submit"
              disabled={blocked}
              className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
            >
              Save slug
            </button>
          </form>
          {snap.storefront?.href ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2 text-sm">
                <a href={snap.storefront.href} target="_blank" rel="noreferrer" className="text-signal underline">
                  Open live storefront
                </a>
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    void navigator.clipboard.writeText(`${publishedBrowserOrigin(window.location.origin)}${snap.storefront?.href || ''}`);
                    setMsgTone('ok');
                    setMsg('Storefront URL copied');
                  }}
                >
                  Copy URL
                </button>
              </div>
              <iframe
                title="Live storefront preview"
                src={snap.storefront.href}
                className="h-[420px] w-full rounded border border-border bg-background"
              />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Save a slug to preview the public storefront.</p>
          )}
        </section>
      )}

      {tab === 'website' && (
        <ResellerWebsiteDesk
          blocked={blocked}
          companyName={r.company_name}
          storefrontHref={snap.storefront?.href || null}
          licenseCustomDomain={Boolean(r.license?.features?.custom_domain)}
          licenseHideBrand={Boolean(r.license?.features?.hide_platform_brand)}
          initialConfig={siteConfig}
          initialDomain={siteDomain}
          post={post}
          onSaved={() => {
            void load();
          }}
        />
      )}

      {tab === 'modules' && (
        <section className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Download first-party module kits, then enable entitlements in the customer portal Modules desk.
          </p>
          {downloadsError ? <p className="text-sm text-rose-400">{downloadsError}</p> : null}
          <ul className="space-y-2 text-sm">
            {downloads
              .filter((d) => d.id.startsWith('module-') || d.id.startsWith('app-'))
              .map((d) => (
                <li key={d.id} className="flex flex-wrap justify-between gap-2 border-b border-border/50 pb-2">
                  <span>{d.name}</span>
                  <a href={d.href} className="text-signal">
                    Download
                  </a>
                </li>
              ))}
          </ul>
          <Link href="/portal/marketplace/" className="text-sm text-signal">
            Open Modules
          </Link>
        </section>
      )}

      {tab === 'downloads' && (
        <section className="space-y-3">
          <p className="text-sm text-muted-foreground">
            TypeScript SDK, OpenAPI, app packs, and module kits. The SDK is not published on npm. Go, Python, and
            Terraform providers are not shipped.
          </p>
          {downloadsError ? <p className="text-sm text-rose-400">{downloadsError}</p> : null}
          <ul className="space-y-2 text-sm">
            {downloads.map((d) => (
              <li key={d.id} className="rounded border border-border p-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-medium">{d.name}</p>
                  <a href={d.href} className="text-signal">
                    Download
                  </a>
                </div>
                <p className="text-xs text-muted-foreground mt-1">{d.description}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'sync' && (
        <section className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Catalog, storefront, and downloads read the same registries. Refresh this office after staff sync apps or
            publish plans.
          </p>
          <button
            type="button"
            className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black"
            onClick={async () => {
              await load();
              const res = await fetch('/api/downloads');
              const json = await res.json().catch(() => ({}));
              if (!res.ok) {
                setDownloads([]);
                setDownloadsError(String(json?.error || json?.detail || `Downloads failed (HTTP ${res.status}).`));
                setSyncNote(`Refresh failed at ${new Date().toLocaleString('en-IN')}. Catalog reload ran; download packs did not.`);
                return;
              }
              setDownloadsError('');
              setDownloads(json.data?.artifacts || []);
              setSyncNote(`Refreshed ${new Date().toLocaleString('en-IN')} · ${(json.data?.artifacts || []).length} download packs`);
            }}
          >
            Refresh catalog and packs
          </button>
          {syncNote && <p className="text-sm text-muted-foreground">{syncNote}</p>}
          <ul className="text-sm text-muted-foreground space-y-1">
            <li>Plans: {snap.catalog?.plans?.length ?? 0} wholesale SKUs from the plan registry</li>
            <li>Customers linked: {snap.kpis?.linkedCustomers ?? 0}</li>
            <li>Storefront: {snap.storefront?.href || 'pending slug'}</li>
          </ul>
        </section>
      )}

      {tab === 'catalog' && (
        <section className="space-y-3">
          <p className="text-sm text-muted-foreground">{snap.catalog?.note}</p>
          <div className="flex flex-wrap gap-2">
            <input
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder="Search plan name or id"
              className="flex-1 min-w-[180px] rounded border border-border bg-background px-3 py-1.5 text-sm"
            />
            <select
              value={catalogFamily}
              onChange={(e) => setCatalogFamily(e.target.value)}
              className="rounded border border-border bg-background px-3 py-1.5 text-sm"
            >
              <option value="all">All families</option>
              {[...new Set((snap.catalog?.plans || []).map((p) => p.category))].sort().map((family) => (
                <option key={family} value={family}>
                  {family.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-muted-foreground">
            {(snap.catalog?.plans || []).length} wholesale SKUs from the plan registry
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(snap.catalog?.plans || [])
              .filter((p) => catalogFamily === 'all' || p.category === catalogFamily)
              .filter((p) => {
                const hay = `${p.name} ${p.id} ${p.category} ${p.short_description}`.toLowerCase();
                return hay.includes(catalogQuery.trim().toLowerCase());
              })
              .map((p) => (
              <div key={p.id} className="rounded border border-border p-3 text-sm">
                <p className="font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {p.category.replace(/_/g, ' ')} · {p.id} · {p.maturity}
                </p>
                <p className="mt-2 font-mono text-signal">{inr(p.price_monthly_paise)}/mo</p>
                {p.price_annual_paise != null && (
                  <p className="font-mono text-xs text-muted-foreground">{inr(p.price_annual_paise)}/yr</p>
                )}
                <p className="text-xs text-muted-foreground mt-2 line-clamp-2">{p.short_description}</p>
                <button
                  type="button"
                  disabled={blocked || !snap.customers?.length}
                  className="mt-3 text-xs text-signal underline disabled:opacity-50"
                  onClick={() => {
                    setOrderPlanId(p.id);
                    setTab('orders');
                  }}
                >
                  Order this plan
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'ledger' && (
        <section className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded border border-border p-3">
              <p className="text-xs text-muted-foreground">Commission payable</p>
              <p className="text-lg font-semibold">{inr(r.commission_payable_paise || 0)}</p>
            </div>
            <div className="rounded border border-border p-3">
              <p className="text-xs text-muted-foreground">Balance</p>
              <p className="text-lg font-semibold">{inr(r.balance_paise || 0)}</p>
            </div>
            <div className="rounded border border-border p-3">
              <p className="text-xs text-muted-foreground">Wholesale credit used</p>
              <p className="text-lg font-semibold">
                {inr(r.credit_used_paise || 0)} / {inr(r.credit_limit_paise || 0)}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="text-lg font-medium">Ledger</h2>
            <div className="flex gap-3 text-sm">
              <a href="/api/reseller/console?export=ledger" className="text-signal">
                Ledger CSV
              </a>
              <a href="/api/reseller/console?export=statement" className="text-signal">
                Statement CSV
              </a>
              <a href="/api/reseller/console?export=statement&format=json" className="text-signal">
                Statement JSON
              </a>
            </div>
          </div>
          <input
            value={ledgerQuery}
            onChange={(e) => setLedgerQuery(e.target.value)}
            placeholder="Filter account, entry, or reference"
            className="rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">Account</th>
                  <th className="py-2 pr-3">Entry</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2">Reference</th>
                </tr>
              </thead>
              <tbody>
                {(snap.ledger || [])
                  .filter((e) => {
                    const hay = `${e.account_type} ${e.entry_type} ${e.reference_type || ''} ${e.reference_id || ''}`.toLowerCase();
                    return hay.includes(ledgerQuery.trim().toLowerCase());
                  })
                  .map((e) => (
                    <tr key={e.id} className="border-t border-border/40">
                      <td className="py-2 pr-3 whitespace-nowrap">{new Date(e.created_at).toLocaleString('en-IN')}</td>
                      <td className="py-2 pr-3">{e.account_type}</td>
                      <td className="py-2 pr-3">{e.entry_type}</td>
                      <td className="py-2 pr-3 font-mono">{inr(e.amount_paise)}</td>
                      <td className="py-2 font-mono">
                        {e.reference_type || '—'} {e.reference_id ? e.reference_id.slice(0, 8) : ''}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {!snap.ledger?.length && <p className="text-sm text-muted-foreground">Empty ledger.</p>}
          </div>
          <h3 className="text-sm font-medium">Payouts (GST / TDS)</h3>
          <p className="text-xs text-muted-foreground">
            Staff record these rows in INR. An optional UTR is stored after a manual transfer. Automatic bank payout is
            not shipped. Wholesale credit used falls when staff record a repayment.
          </p>
          <ul className="text-sm space-y-2">
            {(snap.payouts || []).map((p) => (
              <li key={p.id} className="border-b border-border/50 pb-2">
                Gross {inr(p.gross_paise ?? p.amount_paise)} · TDS {inr(p.tds_paise || 0)} · GST {inr(p.gst_paise || 0)} · Net{' '}
                {inr(p.net_paid_paise ?? p.amount_paise)}
                {p.bank_utr ? ` · UTR ${p.bank_utr}` : ' · UTR pending'}
                <span className="block text-xs text-muted-foreground">{p.note || 'Staff-recorded payout'}</span>
              </li>
            ))}
            {!snap.payouts?.length && <li className="text-muted-foreground">No payouts recorded.</li>}
          </ul>
        </section>
      )}

      {tab === 'keys' && (
        <section className="space-y-4">
          {snap.keysAllowed === false ? (
            <p className="text-sm text-muted-foreground">
              {snap.reseller?.license?.features?.api_keys === false ? (
                <>
                  API keys are not included on this panel license.{' '}
                  <Link href="/vaulthost/checkout?plan=reseller-panel-license-pro&billing=monthly" className="text-signal underline">
                    Upgrade to Pro
                  </Link>
                  {' · '}
                  <Link href="/vaulthost/checkout?plan=reseller-panel-license-business&billing=monthly" className="text-signal underline">
                    Upgrade to Business
                  </Link>
                </>
              ) : (
                <>
                  API keys are disabled in{' '}
                  <Link href="/portal/partners/settings?program=reseller" className="text-signal underline">
                    partner settings
                  </Link>
                  .
                </>
              )}
            </p>
          ) : (
          <form
            className="grid gap-2 sm:grid-cols-2 max-w-xl"
            onSubmit={async (e) => {
              e.preventDefault();
              setMintedKey('');
              const json = await post({
                action: 'mint_key',
                name: keyName,
                kind: keyKind,
                maxOrderPaise: maxOrderInr ? Math.round(Number(maxOrderInr) * 100) : null,
                dailySpendCapPaise: dailyCapInr ? Math.round(Number(dailyCapInr) * 100) : null,
              });
              if (json?.apiKey) {
                setMintedKey(json.apiKey);
                setMsg('API key minted — copy it now');
                load();
              }
            }}
          >
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Key name"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            />
            <select
              value={keyKind}
              onChange={(e) => setKeyKind(e.target.value as typeof keyKind)}
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            >
              <option value="read">read</option>
              <option value="provision">provision</option>
              <option value="billing">billing</option>
            </select>
            <input
              value={maxOrderInr}
              onChange={(e) => setMaxOrderInr(e.target.value)}
              placeholder="Max order ₹ (optional)"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            />
            <input
              value={dailyCapInr}
              onChange={(e) => setDailyCapInr(e.target.value)}
              placeholder="Daily spend cap ₹ (optional)"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            />
            <button
              type="submit"
              disabled={blocked}
              className="sm:col-span-2 rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
            >
              Mint key
            </button>
          </form>
          )}
          <ul className="text-sm space-y-2">
            {(snap.apiKeys || []).map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2">
                <div>
                  <p className="font-medium">
                    {k.name} · <span className="font-mono text-xs">{k.key_prefix}…</span>
                    {!k.is_active && <span className="text-rose-400"> (revoked)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {(k.scopes || []).join(', ') || 'no scopes'} · max order{' '}
                    {k.max_order_paise != null ? inr(k.max_order_paise) : '—'} · daily{' '}
                    {k.daily_spend_cap_paise != null
                      ? `${inr(k.daily_spend_used_paise || 0)} / ${inr(k.daily_spend_cap_paise)}`
                      : '—'}
                  </p>
                </div>
                {k.is_active && (
                  <button
                    type="button"
                    disabled={blocked}
                    className="text-xs text-rose-400"
                    onClick={async () => {
                      if (!window.confirm(`Revoke key ${k.name} (${k.key_prefix}…)? Existing integrations using it will stop.`)) return;
                      const json = await post({ action: 'revoke_key', keyId: k.id });
                      if (json) {
                        setMsg('Key revoked');
                        load();
                      }
                    }}
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
            {!snap.apiKeys?.length && <li className="text-muted-foreground">No keys yet.</li>}
          </ul>
        </section>
      )}

      {tab === 'brand' && (
        <section className="space-y-4 max-w-xl">
          <p className="text-sm text-muted-foreground">
            Co-brand kit for linked customers. Logo, support email, #RRGGBB color, and tagline appear in their portal
            chrome (sidebar / header) after they are linked under Customers. Custom domain / merchant-of-record remains
            a separate legal track —{' '}
            <Link href="/vaulthost/kb/reseller-brand-portal-chrome" className="text-signal underline">
              brand chrome guide
            </Link>
            .
          </p>
          <BrandChromePreview
            displayName={snap?.reseller?.company_name || 'Reseller'}
            logoUrl={brandForm.brand_logo_url}
            primaryColor={brandForm.brand_primary_color}
            tagline={brandForm.brand_tagline}
            supportEmail={brandForm.brand_support_email}
          />
          <form
            className="grid gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const json = await post({ action: 'save_brand', ...brandForm });
              if (json?.ok) {
                setMsg('Brand kit saved — linked customers see this chrome on next portal load');
                load();
              }
            }}
          >
            <input
              value={brandForm.brand_logo_url}
              onChange={(e) => setBrandForm({ ...brandForm, brand_logo_url: e.target.value })}
              placeholder="https://… logo URL"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            />
            <input
              value={brandForm.brand_support_email}
              onChange={(e) => setBrandForm({ ...brandForm, brand_support_email: e.target.value })}
              placeholder="Partner support email"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            />
            <input
              value={brandForm.brand_primary_color}
              onChange={(e) => setBrandForm({ ...brandForm, brand_primary_color: e.target.value })}
              placeholder="#0ea5e9"
              className="rounded border border-border bg-background px-3 py-2 text-sm font-mono"
              disabled={blocked}
            />
            <input
              value={brandForm.brand_tagline}
              onChange={(e) => setBrandForm({ ...brandForm, brand_tagline: e.target.value })}
              placeholder="Tagline"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            />
            <input
              value={brandForm.brand_website_url}
              onChange={(e) => setBrandForm({ ...brandForm, brand_website_url: e.target.value })}
              placeholder="https://partner.example"
              className="rounded border border-border bg-background px-3 py-2 text-sm"
              disabled={blocked}
            />
            <button
              type="submit"
              disabled={blocked}
              className="w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
            >
              Save brand kit
            </button>
          </form>
        </section>
      )}

      {tab === 'webhooks' && (
        <section className="space-y-4">
          <p className="text-sm text-muted-foreground">
            HTTPS endpoints receive HMAC-signed JSON for order.created, order.paid, payout.recorded, customer.linked.
            Verify <code className="text-foreground">X-VaultHost-Signature</code> = sha256(HMAC(secret, timestamp.body)).
          </p>
          {snap?.reseller?.license?.features?.webhooks === false ? (
            <p className="text-sm text-amber-300">
              Starter reseller licenses do not include webhooks.{' '}
              <Link href="/vaulthost/checkout?plan=reseller-panel-license-pro&billing=monthly" className="underline">
                Upgrade to Pro
              </Link>
              {' · '}
              <Link href="/vaulthost/checkout?plan=reseller-panel-license-business&billing=monthly" className="underline">
                Upgrade to Business
              </Link>
            </p>
          ) : null}
          {webhookSecretOnce && (
            <p className="text-xs break-all rounded border border-amber-500/40 bg-amber-500/10 p-2">
              Webhook secret (copy once): {webhookSecretOnce}
            </p>
          )}
          <form
            className="flex flex-wrap gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (snap?.reseller?.license?.features?.webhooks === false) {
                setMsgTone('error');
                setMsg('Webhooks require a Pro or Business reseller license');
                return;
              }
              setWebhookSecretOnce('');
              const json = await post({
                action: 'create_webhook',
                url: webhookUrl,
                events: snap.webhooks?.events || [
                  'order.created',
                  'order.paid',
                  'payout.recorded',
                  'customer.linked',
                ],
              });
              if (json?.secret) {
                setWebhookSecretOnce(json.secret);
                setWebhookUrl('');
                setMsg('Webhook endpoint created');
                load();
              }
            }}
          >
            <input
              required
              type="url"
              disabled={blocked}
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://partner.example/hooks/vaulthost"
              className="flex-1 min-w-[240px] rounded border border-border bg-background px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={blocked}
              className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
            >
              Add endpoint
            </button>
          </form>
          <ul className="text-sm space-y-2">
            {(snap.webhooks?.endpoints || []).map((ep) => (
              <li key={ep.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-2">
                <div>
                  <p className="font-mono text-xs">{ep.url}</p>
                  <p className="text-xs text-muted-foreground">
                    {ep.secret_prefix}… · {(ep.events || []).join(', ')}
                    {!ep.is_active && ' · revoked'}
                  </p>
                </div>
                {ep.is_active && (
                  <button
                    type="button"
                    disabled={blocked}
                    className="text-xs text-rose-400"
                    onClick={async () => {
                      if (!window.confirm(`Revoke webhook ${ep.url}? Deliveries to this endpoint stop.`)) return;
                      const json = await post({ action: 'revoke_webhook', endpointId: ep.id });
                      if (json) {
                        setMsg('Webhook revoked');
                        load();
                      }
                    }}
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
            {!snap.webhooks?.endpoints?.length && (
              <li className="text-muted-foreground">No webhook endpoints yet.</li>
            )}
          </ul>
          <h3 className="text-sm font-medium">Recent deliveries</h3>
          <ul className="text-xs font-mono space-y-1 max-h-48 overflow-auto">
            {(snap.webhooks?.deliveries || []).map((d) => (
              <li key={d.id}>
                {d.created_at} · {d.event_type} · HTTP {d.response_status ?? '—'} ·{' '}
                {d.success ? 'ok' : 'fail'}
              </li>
            ))}
            {!snap.webhooks?.deliveries?.length && (
              <li className="font-sans text-muted-foreground">No deliveries yet.</li>
            )}
          </ul>
        </section>
      )}

      {tab === 'audit' && (
        <section>
          <p className="text-sm text-muted-foreground mb-3">
            Action Gateway events stamped with your reseller_id (empty until agents/API run under your subtree).
          </p>
          <ul className="text-xs font-mono space-y-1 max-h-96 overflow-auto">
            {(snap.audit || []).map((a) => (
              <li key={String(a.id)}>
                {String(a.created_at || '')} · {String(a.target_service)}/{String(a.action_verb)} · tier {String(a.risk_tier)} ·{' '}
                {String(a.outcome)}
              </li>
            ))}
            {!snap.audit?.length && <li className="font-sans text-muted-foreground">No audit rows for this reseller yet.</li>}
          </ul>
        </section>
      )}

      {tab === 'docs' && (
        <section className="space-y-3 text-sm">
          <p className="text-muted-foreground">Operational references for this console.</p>
          <ul className="space-y-2">
            <li>
              <Link className="text-signal" href="/portal/sops">
                Operating guides (SOPs)
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/vaulthost/kb/reseller-console-guide">
                Reseller console guide
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/vaulthost/kb/reseller-api-keys">
                Reseller API keys & spend caps
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/vaulthost/kb/reseller-ledger-gst-tds">
                Dual-track ledger & GST/TDS payouts
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/vaulthost/kb/reseller-brand-portal-chrome">
                Brand kit → portal chrome
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/vaulthost/kb/marketplace-enable-modules">
                Modules: download kits and enable entitlements
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/portal/downloads/">
                Account downloads
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/vaulthost/partner-api">
                Partner API reference
              </Link>
            </li>
            <li>
              <Link className="text-signal" href="/blog/reseller-dual-track-ledger">
                Dual-track ledger article
              </Link>
            </li>
            <li>
              <a className="text-signal" href="/api/platform/connectors">
                Connector catalog JSON
              </a>
              {snap.connectors?.note ? (
                <p className="text-xs text-muted-foreground mt-1">{snap.connectors.note}</p>
              ) : null}
            </li>
            <li>
              <a className="text-signal" href="/api/openapi">
                OpenAPI 3.1
              </a>
            </li>
            <li>
              <Link className="text-signal" href="/portal/partners">
                Partner programs
              </Link>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}

export default ResellerConsole;
