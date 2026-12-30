'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import {
  formatInr,
  formatPaiseAsInr,
  invoiceRupees,
  isPaidStatus,
  isRefundedStatus,
  isUnpaidStatus,
  rowStatus,
  storedRupees,
} from '@/lib/billing/customerLedger';
import { subscriptionDisplayPaise } from '@/lib/billing/subscriptionAmount';
import { PLAN_REGISTRY } from '@/lib/platform/plan-registry';
import { PayOrderButton } from '@/components/portal/PayOrderButton';
import { PayInvoiceButton } from '@/components/portal/PayInvoiceButton';
import { WalletTopupButton } from '@/components/portal/WalletTopupButton';
import { presentInvoiceTax } from '@/lib/billing/invoiceTaxPresentation';

type Row = Record<string, unknown>;

type RangeKey = 'month' | 'quarter' | 'half' | 'all';
type StatusKey = 'all' | 'unpaid' | 'paid' | 'refunded';

function withinRange(iso: unknown, range: RangeKey): boolean {
  if (range === 'all') return true;
  if (typeof iso !== 'string') return false;
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return false;
  const days = range === 'month' ? 31 : range === 'quarter' ? 92 : 183;
  return time >= Date.now() - days * 86_400_000;
}

function matchesStatus(status: string, filter: StatusKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'refunded') return isRefundedStatus(status);
  if (filter === 'paid') return isPaidStatus(status);
  return isUnpaidStatus(status);
}

function formatWhen(iso: unknown): string {
  if (typeof iso !== 'string' || !iso) return 'Date not stored';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Date not stored';
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function statusClass(status: string): string {
  if (isPaidStatus(status)) return 'bg-green-500/10 text-green-500';
  if (isRefundedStatus(status)) return 'bg-purple-500/10 text-purple-400';
  if (isUnpaidStatus(status)) return 'bg-amber-500/10 text-amber-500';
  return 'bg-white/5 text-text-secondary-v4';
}

function Money({ value }: { value: number | null }) {
  return <span className="font-medium text-text-primary-v4">{value == null ? 'Amount not stored' : formatInr(value)}</span>;
}

export function CustomerLedger() {
  const [orders, setOrders] = useState<Row[]>([]);
  const [invoices, setInvoices] = useState<Row[]>([]);
  const [creditNotes, setCreditNotes] = useState<Row[]>([]);
  const [usage, setUsage] = useState<Row[]>([]);
  const [subscriptions, setSubscriptions] = useState<Row[]>([]);
  const [organizations, setOrganizations] = useState<Row[]>([]);
  const [wallet, setWallet] = useState<Row | null>(null);
  const [walletLedger, setWalletLedger] = useState<Row[]>([]);
  const [walletState, setWalletState] = useState<'loading' | 'ready' | 'empty' | 'unavailable'>('loading');
  const [walletOwnerId, setWalletOwnerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [range, setRange] = useState<RangeKey>('all');
  const [statusFilter, setStatusFilter] = useState<StatusKey>('all');
  const [paymentReturn, setPaymentReturn] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('payment') === 'returned' || params.get('renewal') === 'paid') {
      setPaymentReturn('Payment return received. Refreshing invoice and order status.');
      setReloadTick((n) => n + 1);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) setReloadTick((n) => n + 1);
    }, 25_000);
    const onFocus = () => setReloadTick((n) => n + 1);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const supabase = createClient();
      const { data: authData } = await supabase.auth.getUser();
      const user = authData.user;
      if (!user) {
        if (!cancelled) {
          setErrors(['Sign in to see orders, invoices, and credit notes.']);
          setLoading(false);
        }
        return;
      }

      const nextErrors: string[] = [];
      const purchasesRes = await fetch('/api/portal/purchases');
      const purchases = purchasesRes.ok ? await purchasesRes.json().catch(() => ({})) : {};
      const [orderRes, invoiceRes, usageRes, walletRes, notesRes] = await Promise.all([
        Array.isArray(purchases.orders)
          ? Promise.resolve({ data: purchases.orders, error: null })
          : Promise.resolve({ data: [], error: { message: 'purchases' } }),
        Array.isArray(purchases.invoices)
          ? Promise.resolve({ data: purchases.invoices, error: null })
          : Promise.resolve({ data: [], error: { message: 'purchases' } }),
        fetch('/api/portal/usage/explorer?days=30').then(async (res) => {
          const json = res.ok ? await res.json().catch(() => ({})) : {};
          const payload = json.data || json;
          const records = Array.isArray(payload.records) ? payload.records : [];
          return { data: records.slice(0, 20), error: res.ok ? null : { message: 'usage' } };
        }),
        (async () => {
          const { data: grants } = await supabase
            .from('iam_bindings')
            .select('entity_id, role, status')
            .eq('user_id', user.id)
            .eq('entity_type', 'customer');
          const billingOwners = (grants || [])
            .filter((row: { role?: string; status?: string }) => {
              const role = String(row.role || '').toLowerCase();
              const status = String(row.status || 'active').toLowerCase();
              return status === 'active' && (role === 'billing' || role === 'operator');
            })
            .map((row: { entity_id?: string }) => String(row.entity_id || ''))
            .filter(Boolean);
          const walletOwner = billingOwners.length === 1 ? billingOwners[0] : user.id;
          setWalletOwnerId(walletOwner);
          const balanceRes = await supabase
            .from('credit_balances')
            .select('balance_paise, lifetime_credited_paise')
            .eq('user_id', walletOwner)
            .maybeSingle();
          const ledgerRes = await supabase
            .from('credit_ledger')
            .select('id, amount_paise, balance_after_paise, type, description, created_at')
            .eq('user_id', walletOwner)
            .order('created_at', { ascending: false })
            .limit(20);
          return { ...balanceRes, ledger: ledgerRes.error ? [] : ledgerRes.data || [] };
        })(),
        fetch('/api/portal/credit-notes'),
      ]);

      if (orderRes.error) nextErrors.push('Orders could not be loaded.');
      if (invoiceRes.error) nextErrors.push('Invoices could not be loaded.');
      if (usageRes.error) nextErrors.push('Usage records could not be loaded.');

      let notes: Row[] = [];
      if (!notesRes.ok) {
        nextErrors.push('Credit notes could not be loaded.');
      } else {
        const body = await notesRes.json().catch(() => ({}));
        notes = Array.isArray(body.creditNotes) ? body.creditNotes : [];
      }

      if (cancelled) return;
      setOrders(orderRes.data || []);
      setInvoices(invoiceRes.data || []);
      setUsage(usageRes.error ? [] : usageRes.data || []);
      setCreditNotes(notes);
      setErrors(nextErrors);

      if (walletRes.error) setWalletState('unavailable');
      else if (walletRes.data) {
        setWallet(walletRes.data);
        setWalletLedger(Array.isArray((walletRes as { ledger?: Row[] }).ledger) ? (walletRes as { ledger?: Row[] }).ledger || [] : []);
        setWalletState('ready');
      } else {
        setWalletLedger(Array.isArray((walletRes as { ledger?: Row[] }).ledger) ? (walletRes as { ledger?: Row[] }).ledger || [] : []);
        setWalletState('empty');
      }

      setSubscriptions(Array.isArray(purchases.subscriptions) ? purchases.subscriptions : []);
      setOrganizations(Array.isArray(purchases.organizations) ? purchases.organizations : []);
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const ordersById = useMemo(() => {
    const map = new Map<string, Row>();
    for (const order of orders) {
      if (typeof order.id === 'string') map.set(order.id, order);
    }
    return map;
  }, [orders]);

  const visibleOrders = orders.filter(
    (order) => withinRange(order.created_at, range) && matchesStatus(rowStatus(order), statusFilter)
  );
  const visibleInvoices = invoices.filter(
    (invoice) => withinRange(invoice.created_at, range) && matchesStatus(rowStatus(invoice), statusFilter)
  );

  const paidInvoiceTotal = invoices.reduce((sum, invoice) => {
    if (!isPaidStatus(rowStatus(invoice))) return sum;
    return sum + (invoiceRupees(invoice) || 0);
  }, 0);
  const unpaidOrderTotal = orders.reduce((sum, order) => {
    if (!isUnpaidStatus(rowStatus(order))) return sum;
    return sum + (storedRupees(order.total) || 0);
  }, 0);
  const creditNoteTotal = creditNotes.reduce((sum, note) => sum + (storedRupees(note.amount) || 0), 0);

  const planForInvoice = (invoice: Row): string => {
    const order = typeof invoice.order_id === 'string' ? ordersById.get(invoice.order_id) : undefined;
    const name = order?.plan_name || invoice.plan || invoice.plan_name;
    return typeof name === 'string' && name.trim() ? name : 'Plan name not stored';
  };

  return (
    <div className="v4-page w-full max-w-5xl mx-auto space-y-8 min-w-0">
      <div>
        <p className="text-sm text-text-muted-v4 mb-1">Portal → Billing</p>
        <h1 className="text-2xl sm:text-3xl font-bold text-text-primary-v4">Orders, invoices, and credit notes</h1>
        {paymentReturn ? <p className="mt-2 rounded-md border border-signal/30 bg-signal/10 px-3 py-2 text-sm text-text-primary-v4">{paymentReturn}</p> : null}
        <p className="text-sm text-text-secondary-v4 mt-2 max-w-2xl">
          These lists are the rows stored for your account, including unpaid and refunded ones. Tax follows the stored tax profile and amount. Missing tax is shown as unavailable.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-lg border border-hairline bg-ink p-5">
          <div className="text-sm text-text-muted-v4">Paid invoices</div>
          <div className="text-2xl font-bold text-text-primary-v4 mt-1">{formatInr(paidInvoiceTotal)}</div>
        </div>
        <div className="rounded-lg border border-hairline bg-ink p-5">
          <div className="text-sm text-text-muted-v4">Unpaid orders</div>
          <div className="text-2xl font-bold text-text-primary-v4 mt-1">{formatInr(unpaidOrderTotal)}</div>
        </div>
        <div className="rounded-lg border border-hairline bg-ink p-5">
          <div className="text-sm text-text-muted-v4">Credit notes</div>
          <div className="text-2xl font-bold text-text-primary-v4 mt-1">{formatInr(creditNoteTotal)}</div>
        </div>
      </div>

      {!loading && (
        <div className="rounded-lg border border-hairline bg-ink p-5 space-y-1">
          <p className="text-sm text-text-muted-v4">Amount due</p>
          <p className="text-2xl font-bold text-text-primary-v4">
            {formatInr(
              invoices
                .filter((invoice) => isUnpaidStatus(rowStatus(invoice)))
                .reduce((sum, invoice) => {
                  const totalPaise = Math.round(Number(invoiceRupees(invoice) || 0) * 100);
                  const applied = Math.max(0, Math.round(Number(invoice.wallet_applied_paise || 0)));
                  return sum + Math.max(0, totalPaise - applied) / 100;
                }, 0),
            )}
          </p>
          <p className="text-xs text-text-muted-v4">
            Unpaid invoices collect from the wallet first. Any remainder is paid with a Razorpay link. No card is stored.
          </p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <label className="text-sm text-text-secondary-v4 flex items-center gap-2">
          Status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as StatusKey)}
            className="bg-ink-surface border border-hairline rounded-md px-3 py-2 text-sm text-text-primary-v4"
          >
            <option value="all">All</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>
        </label>
        <label className="text-sm text-text-secondary-v4 flex items-center gap-2">
          Created
          <select
            value={range}
            onChange={(event) => setRange(event.target.value as RangeKey)}
            className="bg-ink-surface border border-hairline rounded-md px-3 py-2 text-sm text-text-primary-v4"
          >
            <option value="month">Last 31 days</option>
            <option value="quarter">Last 3 months</option>
            <option value="half">Last 6 months</option>
            <option value="all">All time</option>
          </select>
        </label>
      </div>

      {errors.length > 0 && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300 space-y-1">
          {errors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-text-muted-v4">Loading billing records…</p>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-text-primary-v4">Orders</h2>
            {errors.includes('Orders could not be loaded.') ? (
              <p className="text-sm text-text-muted-v4">Orders could not be loaded.</p>
            ) : visibleOrders.length === 0 ? (
              <p className="text-sm text-text-muted-v4 rounded-lg border border-dashed border-hairline p-6">
                No orders match this filter.
              </p>
            ) : (
              visibleOrders.map((order) => {
                const status = rowStatus(order);
                const taxPresentation = presentInvoiceTax(order);
                const tax = taxPresentation.taxKnown ? taxPresentation.taxAmount : null;
                return (
                  <article key={String(order.id)} className="rounded-lg border border-hairline bg-ink p-4 space-y-2 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary-v4 break-words">
                          {typeof order.plan_name === 'string' && order.plan_name ? order.plan_name : 'Plan name not stored'}
                        </p>
                        <p className="text-xs text-text-muted-v4 break-all">Order {String(order.id)}</p>
                      </div>
                      <span className={`inline-flex w-fit px-2.5 py-1 rounded-full text-xs font-medium capitalize ${statusClass(status)}`}>
                        {status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary-v4">
                      <Money value={storedRupees(order.total)} />
                      {tax != null ? (
                        <span>{taxPresentation.taxLineLabel}: {formatInr(tax)}</span>
                      ) : (
                        <span>Tax unavailable</span>
                      )}
                      <span>{typeof order.billing_cycle === 'string' ? order.billing_cycle : 'Cycle not stored'}</span>
                      <span>{formatWhen(order.created_at)}</span>
                    </div>
                    {isUnpaidStatus(status) && (
                      <p className="text-xs text-text-muted-v4 flex flex-wrap items-center gap-2">
                        {status === 'payment_cancelled'
                          ? 'Your last payment attempt was cancelled.'
                          : status === 'payment_failed'
                            ? 'Your last payment attempt failed.'
                            : 'This order is unpaid.'}
                        <PayOrderButton orderId={String(order.id)} />
                        <Link href="/vaulthost/pricing" className="text-signal hover:underline">
                          or browse plans
                        </Link>
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-text-primary-v4">Invoices</h2>
            {errors.includes('Invoices could not be loaded.') ? (
              <p className="text-sm text-text-muted-v4">Invoices could not be loaded.</p>
            ) : visibleInvoices.length === 0 ? (
              <p className="text-sm text-text-muted-v4 rounded-lg border border-dashed border-hairline p-6">
                No invoices match this filter. Unpaid orders appear above until a paid or refund invoice is stored.
              </p>
            ) : (
              visibleInvoices.map((invoice) => {
                const status = rowStatus(invoice);
                const order = typeof invoice.order_id === 'string' ? ordersById.get(invoice.order_id) : undefined;
                const taxPresentation = presentInvoiceTax(invoice, order);
                const tax = taxPresentation.taxKnown ? taxPresentation.taxAmount : null;
                return (
                  <article key={String(invoice.id)} className="rounded-lg border border-hairline bg-ink p-4 space-y-2 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary-v4 break-words">
                          {typeof invoice.invoice_number === 'string' && invoice.invoice_number
                            ? invoice.invoice_number
                            : `Invoice ${String(invoice.id).slice(0, 8)}`}
                        </p>
                        <p className="text-sm text-text-secondary-v4 break-words">{planForInvoice(invoice)}</p>
                      </div>
                      <span className={`inline-flex w-fit px-2.5 py-1 rounded-full text-xs font-medium capitalize ${statusClass(status)}`}>
                        {status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary-v4">
                      <Money value={invoiceRupees(invoice)} />
                      {tax != null ? (
                        <span>{taxPresentation.taxLineLabel}: {formatInr(tax)}</span>
                      ) : (
                        <span>Tax unavailable</span>
                      )}
                      <span>{formatWhen(invoice.created_at)}</span>
                      {invoice.due_date ? <span>Due {formatWhen(invoice.due_date)}</span> : null}
                      {Number(invoice.wallet_applied_paise || 0) > 0 ? (
                        <span>Wallet applied {formatPaiseAsInr(invoice.wallet_applied_paise)}</span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <Link href={`/portal/invoice/${invoice.id}`} className="text-sm text-signal hover:underline">
                        Open invoice
                      </Link>
                      {!['paid', 'void', 'cancelled', 'refunded'].includes(status) ? (
                        <PayInvoiceButton invoiceId={String(invoice.id)} />
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-text-primary-v4">Credit notes</h2>
            <p className="text-sm text-text-muted-v4">
              A credit note is recorded after a refund. It does not move money by itself.
            </p>
            {errors.includes('Credit notes could not be loaded.') ? (
              <p className="text-sm text-text-muted-v4">Credit notes could not be loaded.</p>
            ) : creditNotes.length === 0 ? (
              <p className="text-sm text-text-muted-v4 rounded-lg border border-dashed border-hairline p-6">
                No credit notes on this account.
              </p>
            ) : (
              creditNotes.map((note) => (
                <article key={String(note.id)} className="rounded-lg border border-hairline bg-ink p-4 space-y-1 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <p className="font-semibold text-text-primary-v4">Credit note</p>
                    <Money value={storedRupees(note.amount)} />
                  </div>
                  <p className="text-sm text-text-secondary-v4 break-words">
                    {typeof note.reason === 'string' && note.reason ? note.reason : 'Reason not stored'}
                  </p>
                  <p className="text-xs text-text-muted-v4 break-all">
                    {note.order_id ? `Order ${String(note.order_id)}` : 'No order id'}
                    {note.invoice_id ? ` · Invoice ${String(note.invoice_id).slice(0, 8)}` : ''}
                    {note.refund_reference ? ` · Refund ${String(note.refund_reference)}` : ''}
                    {' · '}
                    {formatWhen(note.created_at)}
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <a
                      href={`/api/portal/credit-notes/${note.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-signal hover:underline"
                    >
                      Print / download statement
                    </a>
                    {note.invoice_id ? (
                      <Link href={`/portal/invoice/${String(note.invoice_id)}`} className="text-sm text-signal hover:underline">
                        Open linked invoice
                      </Link>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </section>

          <section className="rounded-lg border border-hairline bg-ink p-5 space-y-2">
            <h2 className="text-lg font-semibold text-text-primary-v4">Wallet</h2>
            {walletState === 'ready' && wallet && (
              <p className="text-sm text-text-secondary-v4">
                Balance {formatPaiseAsInr(wallet.balance_paise) || 'not stored'} · Lifetime credited{' '}
                {formatPaiseAsInr(wallet.lifetime_credited_paise) || 'not stored'}
              </p>
            )}
            {walletState === 'empty' && (
              <p className="text-sm text-text-muted-v4">No prepaid balance is stored for this account.</p>
            )}
            {walletState === 'unavailable' && (
              <p className="text-sm text-text-muted-v4">Wallet balance could not be loaded.</p>
            )}
            <p className="text-xs text-text-muted-v4">
              Top up this wallet with Razorpay. Invoice collection uses the wallet first, including a partial balance, then a payment link for the remainder.
            </p>
            {walletState !== 'unavailable' ? <WalletTopupButton ownerUserId={walletOwnerId || undefined} /> : null}
            {walletLedger.length > 0 ? (
              <ul className="pt-2 space-y-2">
                {walletLedger.map((row) => (
                  <li key={String(row.id)} className="text-xs text-text-secondary-v4 flex justify-between gap-3">
                    <span>{String(row.description || row.type || 'Wallet movement')} · {formatWhen(row.created_at)}</span>
                    <span className="font-mono">{formatPaiseAsInr(row.amount_paise) || '—'}</span>
                  </li>
                ))}
              </ul>
            ) : walletState === 'ready' || walletState === 'empty' ? (
              <p className="text-xs text-text-muted-v4">No wallet movements are stored yet.</p>
            ) : null}
          </section>

          <section className="rounded-lg border border-hairline bg-ink p-5 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-text-primary-v4">Subscriptions and tenants</h2>
              <p className="text-sm text-text-secondary-v4 mt-1">
                Each server belongs to the account that paid
                {organizations.length > 0 ? ', and to an organization when you created one' : ''}.
                Auto-renew opens a payable invoice before the period ends. If the wallet covers the invoice it is collected automatically; otherwise you pay the Razorpay link. No card is stored on this platform. Turning renewal off leaves the server in place until the period ends.
              </p>
            </div>
            {organizations.length > 0 && (
              <ul className="text-sm text-text-secondary-v4 space-y-1">
                {organizations.map((member) => {
                  const org = member.organizations as { name?: string; slug?: string } | undefined;
                  return (
                    <li key={String(member.org_id)}>
                      Tenant {org?.name || 'Organization'} · your role {String(member.role || 'member')}
                    </li>
                  );
                })}
              </ul>
            )}
            {subscriptions.length === 0 ? (
              <p className="text-sm text-text-muted-v4">No subscription is stored yet. It appears after a paid server exists.</p>
            ) : (
              subscriptions.map((sub) => {
                const plan =
                  PLAN_REGISTRY.find((item) => item.id === sub.plan_id) ||
                  PLAN_REGISTRY.find((item) => item.name === sub.plan_name);
                const openRenewal = invoices.find((invoice) =>
                  String(invoice.subscription_id || '') === String(sub.id) && isUnpaidStatus(rowStatus(invoice)),
                );
                const renewHref = openRenewal
                  ? `/portal/invoice/${String(openRenewal.id)}`
                  : plan?.category === 'domains' && sub.service_id
                    ? `/portal/domains/?id=${sub.service_id}`
                  : plan && sub.service_id
                    ? `/vaulthost/checkout?plan=${plan.id}&renewal=${sub.service_id}`
                    : '/portal/billing';
                return (
                  <article key={String(sub.id)} className="rounded-lg border border-hairline p-4 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-semibold text-text-primary-v4">{String(sub.plan_name || 'Plan')}</h3>
                      <span className="text-sm text-signal">{formatPaiseAsInr(subscriptionDisplayPaise(sub)) || 'Amount not stored'}</span>
                    </div>
                    <p className="text-sm text-text-secondary-v4">
                      {String(sub.billing_cycle || 'monthly')} · {String(sub.status || 'active')} · period ends {formatWhen(sub.current_period_end)}
                    </p>
                    <p className="text-xs text-text-muted-v4">
                      {sub.auto_renew
                        ? 'Auto-renew is on. A pending invoice is opened in the week before the period ends. Pay it to extend this same server.'
                        : 'Auto-renew is off. This server stays until the period ends, then it is not invoiced again until you turn renewal back on.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Link href={renewHref} className="text-sm text-signal hover:underline">
                        {openRenewal ? 'Pay the open renewal invoice' : 'Pay the next period'}
                      </Link>
                      {openRenewal ? <PayInvoiceButton invoiceId={String(openRenewal.id)} /> : null}
                      <button
                        type="button"
                        className="text-sm text-text-secondary-v4 hover:text-text-primary-v4"
                        onClick={async () => {
                          const res = await fetch('/api/portal/subscription', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ subscriptionId: sub.id, autoRenew: !sub.auto_renew }),
                          });
                          const json = await res.json().catch(() => ({}));
                          if (!res.ok) {
                            setErrors((prev) => [...prev, (json as { error?: string }).error || 'Renewal setting could not be saved']);
                            return;
                          }
                          setSubscriptions((rows) => rows.map((row) => row.id === sub.id ? { ...row, auto_renew: !sub.auto_renew, status: sub.auto_renew ? 'cancel_at_period_end' : 'active' } : row));
                        }}
                      >
                        {sub.auto_renew ? 'Turn auto-renew off' : 'Turn auto-renew on'}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-text-primary-v4">Metered usage</h2>
              <Link href="/portal/usage" className="text-sm text-signal hover:underline">
                Open usage explorer
              </Link>
            </div>
            {errors.includes('Usage records could not be loaded.') ? (
              <p className="text-sm text-text-muted-v4">Usage records could not be loaded.</p>
            ) : usage.length === 0 ? (
              <p className="text-sm text-text-muted-v4 rounded-lg border border-dashed border-hairline p-6">
                No metered usage is recorded for this account.
              </p>
            ) : (
              usage.map((row) => (
                <article key={String(row.id)} className="rounded-lg border border-hairline bg-ink p-4 text-sm space-y-1">
                  <p className="font-medium text-text-primary-v4">
                    {String(row.product_type || 'usage')} · {String(row.quantity ?? '—')} {String(row.unit || '')}
                  </p>
                  <p className="text-text-secondary-v4">
                    {formatPaiseAsInr(row.amount_paise) || 'Amount not stored'} · {formatWhen(row.created_at)}
                  </p>
                </article>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
