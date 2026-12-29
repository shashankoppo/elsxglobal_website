'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminFetch } from './admin-fetch';
import {
  formatInvoiceInr,
  invoiceKind,
  invoiceSegment,
  invoicesToCsv,
  summarizeInvoices,
} from '@/lib/admin/invoiceDesk';
import { RefreshCw } from 'lucide-react';
import { IssuedAtEditor } from '@/components/admin/IssuedAtEditor';
import { BulkBar, DeskPager, DeskToolbar, RecordTags, SelectAll, btn, downloadCsv, metaFacet, opsCall, runEach, useDesk, useRecordMeta, useSelection } from './desk-kit';
import { RecordOps } from './record-ops';
import { toTime } from '@/lib/admin/deskFilters';

type Invoice = Record<string, unknown>;

const SEGMENTS = [
  'all',
  'invoices',
  'credit-notes',
  'paid',
  'unpaid',
  'draft',
  'overdue',
  'void',
  'refunded',
  'tax-missing',
] as const;

function statusClass(status: string) {
  if (status === 'paid') return 'bg-emerald-500/10 text-emerald-400';
  if (status === 'refunded') return 'bg-purple-500/10 text-purple-300';
  if (status === 'void' || status === 'cancelled') return 'bg-muted text-muted-foreground';
  if (status === 'overdue') return 'bg-red-500/10 text-red-400';
  return 'bg-amber-500/10 text-amber-300';
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function invoiceTaxText(inv: Invoice) {
  if (inv.tax_unavailable) return 'Tax unavailable';
  return formatInvoiceInr(inv.display_tax ?? inv.tax_amount);
}

export function InvoicesDesk({
  invoices,
  summary,
  showToast,
  onRefresh,
}: {
  invoices: Invoice[];
  summary?: Record<string, number> | null;
  showToast: (t: 'success' | 'error', m: string) => void;
  onRefresh: () => void;
}) {
  const [rows, setRows] = useState<Invoice[]>(invoices);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [segment, setSegment] = useState<(typeof SEGMENTS)[number]>('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [open, setOpen] = useState<Invoice | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [createdAtDraft, setCreatedAtDraft] = useState('');
  const [createdAtSaving, setCreatedAtSaving] = useState(false);

  const loadInvoices = async (nextQuery = query) => {
    setLoading(true);
    const res = await adminFetch('get-invoices', { q: nextQuery });
    const json = await res.json().catch(() => ({}));
    setLoading(false);
    if (!res.ok) {
      const message = (json as { error?: string }).error || 'Could not load invoices';
      setLoadError(message);
      showToast('error', message);
      return;
    }
    setLoadError(null);
    setRows(((json as { data?: Invoice[] }).data) || []);
    onRefresh();
  };

  useEffect(() => {
    if (invoices.length) setRows(invoices);
  }, [invoices]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const nextSegment = params.get('segment');
    if (q) setQuery(q);
    if (nextSegment && (SEGMENTS as readonly string[]).includes(nextSegment)) {
      setSegment(nextSegment as (typeof SEGMENTS)[number]);
    }
    void loadInvoices(q || '');
    // Load the full desk independently so a silent layout fetch cannot hide invoices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadInvoices(query);
    }, 280);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const liveSummary = useMemo(() => summarizeInvoices(rows), [rows]);
  const cardsSummary = rows.length ? liveSummary : summary || liveSummary;

  const filtered = useMemo(() => {
    return rows.filter((inv) => {
      const status = invoiceSegment(inv.status);
      const kind = invoiceKind(inv);
      if (segment === 'invoices' && kind !== 'invoice') return false;
      if (segment === 'credit-notes' && kind !== 'credit') return false;
      if (segment === 'tax-missing' && !inv.tax_missing) return false;
      if (segment === 'unpaid' && !['unpaid', 'draft', 'overdue', 'pending'].includes(status)) return false;
      if (
        segment !== 'all' &&
        segment !== 'invoices' &&
        segment !== 'credit-notes' &&
        segment !== 'tax-missing' &&
        segment !== 'unpaid' &&
        status !== segment
      ) {
        return false;
      }
      const hay = [inv.id, inv.invoice_number, inv.order_id, inv.customer_email, inv.plan_name, inv.buyer_gstin, inv.user_id]
        .map((v) => String(v || '').toLowerCase())
        .join(' ');
      if (query && !hay.includes(query.toLowerCase())) return false;
      return true;
    });
  }, [rows, segment, query]);

  const meta = useRecordMeta('invoice');
  const selection = useSelection();
  const [bulkBusy, setBulkBusy] = useState(false);
  const totalOf = (inv: Invoice) => Number(inv.display_total ?? inv.total ?? 0) || 0;
  const isOpen = (inv: Invoice) => ['unpaid', 'draft', 'overdue', 'pending'].includes(invoiceSegment(inv.status));
  const desk = useDesk(filtered, {
    desk: 'invoices',
    source: rows,
    date: (inv) => inv.issued_at || inv.created_at,
    dateLabel: 'Issued',
    amount: totalOf,
    amountLabel: 'Total',
    facets: [
      {
        key: 'aging', label: 'Aging', value: (inv) => inv.due_date,
        options: [
          { value: 'current', label: 'Not yet due' }, { value: '1', label: '1–30 days late' },
          { value: '31', label: '31–60 days late' }, { value: '61', label: '60+ days late' },
        ],
        match: (inv, v) => {
          if (!isOpen(inv)) return false;
          const late = (Date.now() - toTime(inv.due_date || inv.created_at)) / 86_400_000;
          if (v === 'current') return late <= 0;
          if (v === '1') return late > 0 && late <= 30;
          if (v === '31') return late > 30 && late <= 60;
          return late > 60;
        },
      },
      { key: 'plan', label: 'Plan', value: (inv) => inv.plan_name },
      { key: 'method', label: 'Payment method', value: (inv) => inv.payment_method },
      { key: 'country', label: 'Country', value: (inv) => inv.billing_country },
      { key: 'tax', label: 'Tax profile', value: (inv) => inv.tax_profile },
      {
        key: 'gst', label: 'Customer type', value: (inv) => inv.buyer_gstin,
        options: [{ value: 'b2b', label: 'Business (GSTIN)' }, { value: 'b2c', label: 'Consumer' }],
        match: (inv, v) => (v === 'b2b' ? Boolean(inv.buyer_gstin) : !inv.buyer_gstin),
      },
      metaFacet<Invoice>(meta, (inv) => inv.id),
    ],
    sorts: [
      { key: 'issued', label: 'Issued', value: (inv) => toTime(inv.issued_at || inv.created_at) },
      { key: 'due', label: 'Due date', value: (inv) => toTime(inv.due_date), dir: 'asc' },
      { key: 'total', label: 'Total', value: totalOf },
      { key: 'customer', label: 'Customer', value: (inv) => inv.customer_email, dir: 'asc' },
      { key: 'number', label: 'Invoice number', value: (inv) => inv.invoice_number, dir: 'asc' },
    ],
  });

  const bulkInvoices = async (label: string, action: string, extra: Record<string, unknown> = {}, onlyOpen = false) => {
    const ids = selection.ids.filter((id) => !onlyOpen || rows.some((r) => String(r.id) === id && isOpen(r)));
    if (!ids.length) { showToast('error', 'None of the selected invoices are outstanding'); return; }
    if (!window.confirm(`${label} for ${ids.length} invoice(s)?`)) return;
    setBulkBusy(true);
    const r = await runEach(ids, async (id) => (await opsCall(action, { invoiceId: id, ...extra })).ok);
    setBulkBusy(false);
    showToast(r.failed ? 'error' : 'success', `${label}: ${r.done} done${r.failed ? `, ${r.failed} failed` : ''}`);
    selection.clear();
    await loadInvoices();
  };

  const setInvoiceStatus = async (invoiceId: string, status: string) => {
    if ((status === 'paid' || status === 'void') && !window.confirm(`Mark invoice ${status}? This writes hosting_invoices.`)) return;
    let transactionId = '';
    if (status === 'paid') {
      const utr = window.prompt('Optional UTR or payment reference for this staff-recorded payment. Leave blank if none.', '');
      if (utr === null) return;
      transactionId = utr.trim();
    }
    setBusyId(invoiceId);
    const res = await adminFetch('update-invoice-status', { invoiceId, status, transactionId });
    const err = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      showToast('error', (err as { error?: string }).error || 'Invoice update failed');
      return;
    }
    showToast('success', `Invoice marked ${status}`);
    await loadInvoices();
  };

  const openInvoice = async (inv: Invoice) => {
    setOpen(inv);
    setDetail(null);
    const res = await adminFetch('invoice-detail', { invoiceId: inv.id });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      const payload = json as { invoice?: Invoice; order?: Invoice; creditNotes?: Invoice[] };
      setDetail(payload);
      if (payload.invoice) {
        setOpen(payload.invoice);
        setCreatedAtDraft(String(payload.invoice.issued_at || payload.invoice.created_at || ''));
      }
    } else {
      showToast('error', (json as { error?: string }).error || 'Could not open invoice');
    }
  };

  const repairTax = async (invoiceId: string) => {
    setBusyId(invoiceId);
    const res = await adminFetch('repair-invoice-tax', { invoiceId });
    const json = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      showToast('error', (json as { error?: string }).error || 'Tax repair failed');
      return;
    }
    showToast('success', (json as { message?: string }).message || 'GST recorded on this invoice');
    await loadInvoices();
    if (open?.id === invoiceId) void openInvoice({ ...open, id: invoiceId });
  };

  const collectInvoice = async (invoiceId: string) => {
    if (!window.confirm('Collect this invoice from the wallet, or issue a Razorpay payment link if the wallet cannot cover it?')) return;
    setBusyId(invoiceId);
    const res = await adminFetch('collect-invoice', { invoiceId });
    const json = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      showToast('error', (json as { error?: string }).error || 'Invoice collection failed');
      return;
    }
    const payload = json as { message?: string; shortUrl?: string | null };
    showToast('success', payload.message || 'Collection attempted');
    if (payload.shortUrl) {
      window.open(payload.shortUrl, '_blank', 'noopener,noreferrer');
    }
    await loadInvoices();
  };

  const sendCopy = async (invoiceId: string) => {
    setBusyId(invoiceId);
    const res = await adminFetch('send-invoice-copy', { invoiceId });
    const json = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) {
      showToast('error', (json as { error?: string }).error || 'Invoice email failed');
      return;
    }
    showToast('success', 'Invoice copy queued to the customer');
  };

  const exportCsv = () => downloadCsv(`invoices-${segment}`, invoicesToCsv(desk.filtered));

  const printInvoice = (inv: Invoice) => {
    const popup = window.open('', '_blank', 'noopener,noreferrer,width=800,height=900');
    if (!popup) {
      showToast('error', 'Allow pop-ups to print this invoice');
      return;
    }
    popup.document.write(`<!doctype html><html><head><title>${escapeHtml(inv.invoice_number)}</title>
      <style>body{font-family:sans-serif;padding:32px;color:#111} h1{font-size:20px} td{padding:6px 12px 6px 0}</style>
      </head><body>
      <h1>Invoice ${escapeHtml(inv.invoice_number)}</h1>
      <table>
        <tr><td>Customer</td><td>${escapeHtml(inv.customer_email || '—')}</td></tr>
        <tr><td>Plan</td><td>${escapeHtml(inv.plan_name || '—')}</td></tr>
        <tr><td>Order</td><td>${escapeHtml(inv.order_id || '—')}</td></tr>
        <tr><td>GSTIN</td><td>${escapeHtml(inv.buyer_gstin || '—')}</td></tr>
        <tr><td>Country</td><td>${escapeHtml(inv.billing_country || '—')}</td></tr>
        <tr><td>Tax profile</td><td>${escapeHtml(inv.tax_line_label || inv.tax_profile || 'Tax unavailable')}</td></tr>
        <tr><td>Amount</td><td>${escapeHtml(formatInvoiceInr(inv.display_amount ?? inv.amount))}</td></tr>
        <tr><td>Tax</td><td>${escapeHtml(invoiceTaxText(inv))}</td></tr>
        <tr><td>Total</td><td>${escapeHtml(formatInvoiceInr(inv.display_total ?? inv.total))}</td></tr>
        <tr><td>Status</td><td>${escapeHtml(inv.status)}</td></tr>
      </table>
      </body></html>`);
    popup.document.close();
    popup.focus();
    popup.print();
  };

  const cards = [
    { label: 'Invoices', value: cardsSummary?.invoices ?? cardsSummary?.count ?? rows.length },
    { label: 'Credit notes', value: cardsSummary?.credits ?? 0 },
    { label: 'Paid', value: cardsSummary?.paid ?? 0 },
    { label: 'Outstanding', value: cardsSummary?.unpaid ?? 0 },
    { label: 'Amount due', value: formatInvoiceInr(cardsSummary?.outstandingTotal ?? 0) },
    { label: 'Tax missing', value: cardsSummary?.taxMissing ?? 0 },
    { label: 'Paid total', value: formatInvoiceInr(cardsSummary?.paidTotal ?? 0) },
  ];

  const order = (detail?.order || null) as Invoice | null;
  const creditNotes = (detail?.creditNotes || []) as Invoice[];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50 gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Billing &amp; Invoices</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Open any invoice or credit note, filter by customer or status, copy stored order tax when it is missing, and send a copy.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-border text-[13px] font-medium hover:bg-muted/50">
            Export CSV
          </button>
          <a href="/admin/billing/?tab=tax" className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-border text-[13px] font-medium hover:bg-muted/50">
            Export GST-R1
          </a>
          <button onClick={() => void loadInvoices()} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[13px] font-medium">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh
          </button>
        </div>
      </div>

      {loadError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-300">{loadError}</div>
      ) : null}

      <div className="grid grid-cols-2 md:grid-cols-7 gap-2">
        {cards.map((card) => (
          <div key={card.label} className="rounded-lg border border-border bg-muted/10 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{card.label}</p>
            <p className="text-sm font-semibold mt-1">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {SEGMENTS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSegment(key)}
            className={`rounded-full border px-3 py-1 text-[11px] uppercase tracking-wider ${
              segment === key ? 'bg-signal/15 border-signal/40' : 'border-border text-muted-foreground'
            }`}
          >
            {key.replace('-', ' ')}
          </button>
        ))}
      </div>

      <DeskToolbar
        desk={desk}
        query={query}
        onQuery={setQuery}
        placeholder="Search invoice, customer, plan, GSTIN, order"
        status={segment}
        onStatus={(v) => setSegment((SEGMENTS as readonly string[]).includes(v) ? (v as (typeof SEGMENTS)[number]) : 'all')}
      />
      <BulkBar count={selection.ids.length} onClear={selection.clear} busy={bulkBusy}>
        <button type="button" className={btn} onClick={() => void bulkInvoices('Email copy', 'send-invoice-copy')}>Email copies</button>
        <button type="button" className={btn} onClick={() => void bulkInvoices('Collect', 'collect-invoice', {}, true)}>Collect</button>
        <button type="button" className={btn} onClick={() => void bulkInvoices('Mark overdue', 'update-invoice-status', { status: 'overdue' }, true)}>Mark overdue</button>
        <button type="button" className={btn} onClick={() => void bulkInvoices('Mark paid', 'update-invoice-status', { status: 'paid' }, true)}>Mark paid</button>
        <button type="button" className={btn} onClick={() => downloadCsv('invoices-selected', invoicesToCsv(rows.filter((r) => selection.has(String(r.id)))))}>Export selected</button>
      </BulkBar>

      {desk.filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center">
          <p className="text-[13px] text-muted-foreground">{loading ? 'Loading invoices…' : 'No invoices match this segment.'}</p>
        </div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2 w-8"><SelectAll all={desk.visible.map((i) => String(i.id))} ids={selection.ids} onChange={selection.set} /></th>
                  <th className="px-3 py-2">Invoice</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Plan</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">Tax</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {desk.visible.map((inv) => {
                  const status = invoiceSegment(inv.status);
                  return (
                    <tr key={String(inv.id)} className="border-b border-border/30 hover:bg-muted/10">
                      <td className="px-3 py-2">
                        <input type="checkbox" aria-label={`Select ${String(inv.invoice_number || inv.id)}`} checked={selection.has(String(inv.id))} onChange={() => selection.toggle(String(inv.id))} />
                      </td>
                      <td className="px-3 py-2">
                        <button type="button" className="font-mono text-[11px] hover:underline" onClick={() => void openInvoice(inv)}>
                          {String(inv.invoice_number || inv.id)}
                        </button>
                        <p className="text-[10px] text-muted-foreground uppercase">{invoiceKind(inv) === 'credit' ? 'Credit note' : 'Tax invoice'}</p>
                        <RecordTags meta={meta.get(String(inv.id))} />
                      </td>
                      <td className="px-3 py-2">{String(inv.customer_email || (inv.user_id ? 'Account email unresolved' : 'No customer attached'))}</td>
                      <td className="px-3 py-2">{String(inv.plan_name || '—')}</td>
                      <td className="px-3 py-2 text-right">{formatInvoiceInr(inv.display_amount ?? inv.amount)}</td>
                      <td className="px-3 py-2 text-right">
                        {invoiceTaxText(inv)}
                        {inv.tax_line_label ? <span className="block text-[10px] text-muted-foreground">{String(inv.tax_line_label)}</span> : null}
                        {inv.tax_missing ? <span className="block text-[10px] text-amber-400">Tax not recorded on invoice</span> : null}
                      </td>
                      <td className="px-3 py-2 text-right font-medium">{formatInvoiceInr(inv.display_total ?? inv.total)}</td>
                      <td className="px-3 py-2">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${statusClass(status)}`}>{status}</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{inv.created_at ? new Date(String(inv.created_at)).toLocaleDateString('en-IN') : '—'}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex gap-1">
                          <button type="button" className="px-2 py-1 rounded bg-muted text-[10px]" onClick={() => void openInvoice(inv)}>Open</button>
                          {['unpaid', 'draft', 'overdue', 'pending'].includes(status) && (
                            <>
                              <button type="button" disabled={busyId === inv.id} className="px-2 py-1 rounded bg-signal/20 text-signal text-[10px]" onClick={() => void collectInvoice(String(inv.id))}>
                                Collect
                              </button>
                              <button type="button" disabled={busyId === inv.id} className="px-2 py-1 rounded bg-green-500/10 text-green-500 text-[10px]" onClick={() => void setInvoiceStatus(String(inv.id), 'paid')}>
                                Mark paid
                              </button>
                            </>
                          )}
                          {status !== 'void' && status !== 'paid' && status !== 'refunded' && (
                            <button type="button" disabled={busyId === inv.id} className="px-2 py-1 rounded bg-muted text-[10px]" onClick={() => void setInvoiceStatus(String(inv.id), 'void')}>
                              Void
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <DeskPager desk={desk} />
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => { setOpen(null); setDetail(null); }}>
          <div className="w-full max-w-2xl h-full overflow-y-auto bg-background border-l border-border p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">{invoiceKind(open) === 'credit' ? 'Credit note' : 'Invoice'}</p>
                <h2 className="text-lg font-semibold font-mono">{String(open.invoice_number)}</h2>
              </div>
              <button type="button" className="text-sm underline" onClick={() => { setOpen(null); setDetail(null); }}>Close</button>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-[13px]">
              <div><dt className="text-muted-foreground">Customer</dt><dd>{String(open.customer_email || '—')}</dd></div>
              <div><dt className="text-muted-foreground">Plan</dt><dd>{String(open.plan_name || '—')}</dd></div>
              <div><dt className="text-muted-foreground">Order</dt><dd className="font-mono text-[11px]">{String(open.order_id || '—')}</dd></div>
              <div><dt className="text-muted-foreground">GSTIN</dt><dd>{String(open.buyer_gstin || '—')}</dd></div>
              <div><dt className="text-muted-foreground">Amount</dt><dd>{formatInvoiceInr(open.display_amount ?? open.amount)}</dd></div>
              <div><dt className="text-muted-foreground">Tax</dt><dd>{invoiceTaxText(open)}</dd></div>
              <div><dt className="text-muted-foreground">Tax profile</dt><dd>{String(open.tax_line_label || open.tax_profile || 'Tax unavailable')}</dd></div>
              <div><dt className="text-muted-foreground">Total</dt><dd>{formatInvoiceInr(open.display_total ?? open.total)}</dd></div>
              <div><dt className="text-muted-foreground">Status</dt><dd className="uppercase">{String(open.status)}</dd></div>
              <div><dt className="text-muted-foreground">Payment</dt><dd>{String(open.payment_status || order?.payment_status || '—')}</dd></div>
              <div><dt className="text-muted-foreground">Country</dt><dd>{String(open.billing_country || '—')}</dd></div>
              <div><dt className="text-muted-foreground">Created</dt><dd>{open.created_at ? new Date(String(open.created_at)).toLocaleString('en-IN') : '—'}</dd></div>
              <div><dt className="text-muted-foreground">Issued</dt><dd>{open.issued_at || open.created_at ? new Date(String(open.issued_at || open.created_at)).toLocaleString('en-IN') : '—'}</dd></div>
              <div><dt className="text-muted-foreground">Wallet applied</dt><dd>{open.wallet_applied_paise ? `₹${(Number(open.wallet_applied_paise) / 100).toLocaleString('en-IN')}` : '—'}</dd></div>
              <div><dt className="text-muted-foreground">Amount due</dt><dd>{formatInvoiceInr(Math.max(0, Number(open.display_total ?? open.total ?? 0) - Math.max(0, Number(open.wallet_applied_paise || 0)) / 100))}</dd></div>
            </dl>
            <IssuedAtEditor
              createdAt={open.created_at}
              issuedAt={createdAtDraft || open.issued_at || open.created_at}
              onChange={setCreatedAtDraft}
              saving={createdAtSaving}
              onSave={() => {
                void (async () => {
                  setCreatedAtSaving(true);
                  const res = await adminFetch('update-record-issued-at', {
                    entity: 'invoice',
                    id: open.id,
                    issuedAt: createdAtDraft || open.issued_at || open.created_at,
                  });
                  const json = await res.json().catch(() => ({}));
                  setCreatedAtSaving(false);
                  if (!res.ok) {
                    showToast('error', (json as { error?: string }).error || 'Issued date could not be saved');
                    return;
                  }
                  showToast('success', 'Invoice issued date saved. Created and activity log times stay unchanged.');
                  await loadInvoices();
                  void openInvoice({
                    ...open,
                    issued_at: (json as { issued_at?: string }).issued_at || createdAtDraft,
                    created_at: (json as { created_at?: string }).created_at || open.created_at,
                  });
                })();
              }}
            />
            {open.invoice_note ? (
              <p className="text-[12px] text-muted-foreground">{String(open.invoice_note)}</p>
            ) : null}
            {open.tax_missing ? (
              <p className="text-[12px] text-amber-300">
                Tax is missing on this invoice. Repair copies stored tax from the order, or stored export 0% GST from the tax profile or billing country. Amount and total are not split into tax, and India GST is not invented. Settlement stays INR.
              </p>
            ) : null}
            {open.tax_unavailable ? (
              <p className="text-[12px] text-amber-300">Tax unavailable. Stored tax amount and tax profile are missing.</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded bg-muted px-3 py-1.5 text-[12px]" onClick={() => printInvoice(open)}>Print</button>
              <button type="button" className="rounded bg-muted px-3 py-1.5 text-[12px]" disabled={busyId === open.id} onClick={() => void sendCopy(String(open.id))}>Email customer</button>
              {open.gst_repairable ? (
                <button type="button" className="rounded bg-signal text-black px-3 py-1.5 text-[12px] font-semibold" disabled={busyId === open.id} onClick={() => void repairTax(String(open.id))}>
                  Copy stored tax
                </button>
              ) : null}
              {['unpaid', 'draft', 'overdue', 'pending'].includes(String(open.status || '').toLowerCase()) ? (
                <>
                  <button type="button" className="rounded bg-signal/20 text-signal px-3 py-1.5 text-[12px]" disabled={busyId === open.id} onClick={() => void collectInvoice(String(open.id))}>Collect</button>
                  <button type="button" className="rounded bg-green-500/10 text-green-500 px-3 py-1.5 text-[12px]" disabled={busyId === open.id} onClick={() => void setInvoiceStatus(String(open.id), 'paid')}>Mark paid</button>
                </>
              ) : null}
              {['unpaid', 'draft', 'pending'].includes(String(open.status || '').toLowerCase()) ? (
                <button type="button" className="rounded border border-border px-3 py-1.5 text-[12px]" onClick={() => void setInvoiceStatus(String(open.id), 'overdue')}>Mark overdue</button>
              ) : null}
              {open.order_id ? (
                <a href={`/admin/orders/?q=${encodeURIComponent(String(open.order_id))}`} className="rounded border border-border px-3 py-1.5 text-[12px]">Open order</a>
              ) : null}
              <a href="/admin/credit-notes/" className="rounded border border-border px-3 py-1.5 text-[12px]">Credit notes</a>
            </div>
            <RecordOps
              entity="invoice"
              id={String(open.id)}
              label={`Invoice ${String(open.invoice_number || open.id)}`}
              customerEmail={String(open.customer_email || order?.user_email || '')}
              userId={String(open.user_id || '')}
            />
            {order ? (
              <div className="rounded-lg border border-border p-3 text-[12px] space-y-1">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Linked order</p>
                <p>Status: {String(order.status || '—')} · Payment: {String(order.payment_status || '—')}</p>
                <p>Plan: {String(order.plan_name || order.plan_id || '—')}</p>
                <p>Customer: {String(order.user_email || '—')}</p>
                <p>Order total: {formatInvoiceInr(order.total)} · Tax: {formatInvoiceInr(order.tax_amount)} · Profile: {String(order.tax_profile || '—')}</p>
              </div>
            ) : null}
            {creditNotes.length ? (
              <div className="rounded-lg border border-border p-3 text-[12px] space-y-2">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Credit notes</p>
                {creditNotes.map((note) => (
                  <p key={String(note.id)}>
                    {String(note.reason || 'Credit note')} · {formatInvoiceInr(note.amount)}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
