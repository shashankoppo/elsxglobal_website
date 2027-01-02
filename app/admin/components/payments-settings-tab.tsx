'use client';

import { BulkBar, DeskPager, DeskToolbar, RecordTags, SelectAll, btn, ctl, metaFacet, opsCall, runEach, useDesk, useRecordMeta, useSelection } from './desk-kit';
import { RecordOps } from './record-ops';
import { toTime, type Row } from '@/lib/admin/deskFilters';

import { useState, useEffect, useCallback } from 'react';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { adminFetch, createClient } from './admin-fetch';
import { CONTACT } from '@/lib/contact';
import { publicTrustBadges } from '@/lib/site/siteSettingsPublic';
import {
  Loader2, RefreshCw, Search, X as XIcon, Send,
  Users, Receipt, Wallet, TrendingUp, DollarSign, Database as DbIcon,
  CreditCard, QrCode, Building2, Upload, Eye, EyeOff, Settings,
  BadgeCheck, ExternalLink, Trash2, Plus, Save, Check,
} from 'lucide-react';

// ─── INVOICES ────────────────────────────────────────────────
export function InvoicesTab({ invoices, statusColors, showToast, onRefresh }: { invoices: Record<string, unknown>[]; statusColors: Record<string, string>; showToast: (t: 'success'|'error', m: string) => void; onRefresh: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const setInvoiceStatus = async (invoiceId: string, status: string) => {
    setBusyId(invoiceId);
    const res = await adminFetch('update-invoice-status', { invoiceId, status });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast('error', (err as { error?: string }).error || 'Invoice update failed');
    } else {
      showToast('success', `Invoice marked ${status}`);
      onRefresh();
    }
    setBusyId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50 gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Billing &amp; Invoices</h1>
          <p className="text-[13px] text-muted-foreground mt-1">Mark paid/void and reconcile hosting_invoices. GST-R1 export lives on Billing → Tax.</p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/admin/billing?tab=tax"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-border text-[13px] font-medium hover:bg-muted/50 transition-colors"
          >
            Export GST-R1
          </a>
          <button onClick={onRefresh} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[13px] font-medium transition-colors">
            <RefreshCw className="h-3.5 w-3.5" />Refresh
          </button>
        </div>
      </div>
      {invoices.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5"><Receipt className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" /><p className="text-[13px] text-muted-foreground">No invoices generated yet.</p></div>
      ) : (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
              <th className="px-4 py-2 font-medium">Invoice #</th>
              <th className="px-4 py-2 font-medium">Order</th>
              <th className="px-4 py-2 font-medium text-right">Amount</th>
              <th className="px-4 py-2 font-medium text-right">Tax</th>
              <th className="px-4 py-2 font-medium text-right">Total</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium text-right">Date</th>
              <th className="px-4 py-2 font-medium text-center">Actions</th>
            </tr></thead>
            <tbody className="text-[12px]">
              {invoices.map((inv) => (
                <tr key={inv.id as string} className="border-b border-border/30 hover:bg-muted/10 transition-colors last:border-0">
                  <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">{inv.invoice_number as string}</td>
                  <td className="px-4 py-2.5 font-mono text-[10px] text-muted-foreground">{(inv.order_id as string)?.slice(0, 8) || '—'}</td>
                  <td className="px-4 py-2.5 text-right">₹{(Number(inv.amount) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground">₹{(Number(inv.tax_amount) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-foreground">₹{(Number(inv.total) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                  <td className="px-4 py-2.5"><span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[inv.status as string] || 'text-muted-foreground bg-muted'}`}>{inv.status as string}</span></td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">{inv.created_at ? new Date(inv.created_at as string).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-2.5 text-center">
                    <div className="inline-flex items-center gap-1">
                      {(inv.status === 'unpaid' || inv.status === 'draft' || inv.status === 'overdue') && (
                        <button
                          disabled={busyId === inv.id}
                          onClick={() => setInvoiceStatus(inv.id as string, 'paid')}
                          className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-green-500/10 text-green-600 hover:bg-green-500/20 transition-colors disabled:opacity-50"
                        >
                          {busyId === inv.id ? '…' : 'Mark Paid'}
                        </button>
                      )}
                      {inv.status !== 'void' && inv.status !== 'paid' && (
                        <button
                          disabled={busyId === inv.id}
                          onClick={() => setInvoiceStatus(inv.id as string, 'void')}
                          className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-muted text-muted-foreground hover:bg-muted/80 transition-colors disabled:opacity-50"
                        >
                          Void
                        </button>
                      )}
                      {inv.status === 'paid' ? '—' : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}

// ─── LEADS ───────────────────────────────────────────────────
const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'lost', 'converted'];

export function LeadsTab({ leads, onRefresh, statusColors, loadError }: { leads: Record<string, unknown>[]; onRefresh: () => void; statusColors: Record<string, string>; loadError?: string }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedQuery = useDebouncedValue(query, 280);
  const [rows, setRows] = useState(leads);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [openLead, setOpenLead] = useState<Record<string, unknown> | null>(null);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    setRows(leads);
  }, [leads]);

  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const q = params?.get('q') || '';
    const status = params?.get('status') || '';
    if (q) setQuery(q);
    if (status) setStatusFilter(status);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await adminFetch('get-leads', { q: debouncedQuery, status: statusFilter, limit: 500 });
      const json = await res.json().catch(() => ({}));
      if (cancelled) return;
      if (!res.ok) {
        setSearchError((json as { error?: string }).error || 'Leads could not be searched');
        return;
      }
      setSearchError('');
      setRows(((json as { data?: Record<string, unknown>[] }).data || []) as Record<string, unknown>[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, statusFilter]);

  const visible = rows.filter((lead) => {
    if (statusFilter !== 'all' && String(lead.status || 'new') !== statusFilter) return false;
    const hay = `${lead.id || ''} ${lead.full_name || ''} ${lead.work_email || ''} ${lead.company || ''} ${lead.intent || ''} ${lead.status || ''}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });
  const meta = useRecordMeta('lead');
  const selection = useSelection();
  const [bulkBusy, setBulkBusy] = useState(false);
  const desk = useDesk(visible, {
    desk: 'leads',
    source: rows,
    date: (l) => l.created_at,
    dateLabel: 'Received',
    facets: [
      { key: 'intent', label: 'Intent', value: (l) => l.intent },
      { key: 'source', label: 'Source', value: (l) => l.source },
      { key: 'company', label: 'Company', value: (l) => l.company },
      metaFacet<Row>(meta, (l) => l.id),
    ],
    sorts: [
      { key: 'created', label: 'Received', value: (l) => toTime(l.created_at) },
      { key: 'name', label: 'Name', value: (l) => l.full_name, dir: 'asc' },
      { key: 'company', label: 'Company', value: (l) => l.company, dir: 'asc' },
      { key: 'status', label: 'Status', value: (l) => l.status || 'new', dir: 'asc' },
    ],
    columns: [
      { label: 'Lead ID', value: (l) => l.id }, { label: 'Name', value: (l) => l.full_name },
      { label: 'Email', value: (l) => l.work_email }, { label: 'Phone', value: (l) => l.phone },
      { label: 'Company', value: (l) => l.company }, { label: 'Intent', value: (l) => l.intent },
      { label: 'Source', value: (l) => l.source }, { label: 'Status', value: (l) => l.status || 'new' },
      { label: 'Received', value: (l) => l.created_at },
    ],
  });
  const bulkLeads = async (status: string) => {
    if (!window.confirm(`Move ${selection.ids.length} lead(s) to ${status}?`)) return;
    setBulkBusy(true);
    const r = await runEach(selection.ids, async (id) => (await opsCall('update-lead', { id, status })).ok);
    setBulkBusy(false);
    setMsg(`Moved ${r.done} lead(s) to ${status}${r.failed ? `, ${r.failed} failed` : ''}`);
    selection.clear();
    onRefresh();
  };

  async function setLeadStatus(id: string, status: string) {
    setBusy(id);
    setMsg('');
    const res = await adminFetch('update-lead', { id, status });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Lead update failed');
      return;
    }
    setMsg(`Lead marked ${status}`);
    onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50">
        <div><h1 className="text-xl font-semibold text-foreground">Leads</h1><p className="text-[13px] text-muted-foreground mt-1">Inbound leads from the local <span className="font-mono">leads</span> table — optional Odoo push is separate, not a live sync view</p></div>
        <button onClick={onRefresh} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[13px] font-medium transition-colors"><RefreshCw className="h-3.5 w-3.5" />Refresh</button>
      </div>
      <DeskToolbar
        desk={desk} query={query} onQuery={setQuery} placeholder="Search name, email, company, or intent"
        status={statusFilter} onStatus={setStatusFilter} statuses={LEAD_STATUSES}
        presets={[{ label: 'All' }, { label: 'New', status: 'new' }, { label: 'Qualified', status: 'qualified' }, { label: 'This week', filters: { range: '7d' } }]}
      />
      <BulkBar count={selection.ids.length} onClear={selection.clear} busy={bulkBusy}>
        <select aria-label="Move leads" className={ctl} value="" onChange={(e) => { if (e.target.value) void bulkLeads(e.target.value); }}>
          <option value="">Move to…</option>
          {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button type="button" className={btn} onClick={() => desk.exportCsv(rows.filter((l) => selection.has(String(l.id))))}>Export selected</button>
      </BulkBar>
      {loadError || searchError ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400 flex items-center justify-between gap-2">
          <span>{loadError || searchError}</span>
          <button type="button" className="underline" onClick={onRefresh}>Retry</button>
        </div>
      ) : null}
      {msg && <p className="text-[13px] text-muted-foreground">{msg}</p>}
      <div className="grid grid-cols-4 gap-3">
        {[{ label: 'Total Leads', value: rows.length, icon: Users, color: '#00ffcc' }, { label: 'New', value: rows.filter((l) => (l.status as string) === 'new' || !(l.status as string)).length, icon: TrendingUp, color: '#10b981' }, { label: 'Contacted', value: rows.filter((l) => (l.status as string) === 'contacted').length, icon: Check, color: '#0ea5e9' }, { label: 'Qualified', value: rows.filter((l) => (l.status as string) === 'qualified').length, icon: DollarSign, color: '#f59e0b' }].map((stat) => (
          <div key={stat.label} className="p-3 rounded-lg bg-muted/20 border border-border/50 flex items-center justify-between">
            <div className="flex items-center gap-2.5"><stat.icon className="h-4 w-4" style={{ color: stat.color }} /><span className="text-[13px] text-muted-foreground">{stat.label}</span></div>
            <span className="text-[15px] font-semibold text-foreground">{stat.value}</span>
          </div>
        ))}
      </div>
      {loadError || searchError ? null : desk.filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5"><DbIcon className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" /><p className="text-[13px] text-muted-foreground">{rows.length === 0 && !query && statusFilter === 'all' ? 'No leads yet.' : 'No leads match this filter.'}</p></div>
      ) : (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
              <th className="px-3 py-2 w-8"><SelectAll all={desk.visible.map((l) => String(l.id))} ids={selection.ids} onChange={selection.set} /></th>
              <th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Email</th><th className="px-4 py-2 font-medium">Intent</th><th className="px-4 py-2 font-medium">Company</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Move</th><th className="px-4 py-2 font-medium text-right">Date</th>
            </tr></thead>
            <tbody className="text-[12px]">
              {desk.visible.map((lead) => (
                <tr key={lead.id as string} className="border-b border-border/30 hover:bg-muted/10 transition-colors last:border-0">
                  <td className="px-3 py-2.5"><input type="checkbox" aria-label={`Select ${String(lead.full_name || lead.id)}`} checked={selection.has(String(lead.id))} onChange={() => selection.toggle(String(lead.id))} /></td>
                  <td className="px-4 py-2.5 font-medium text-foreground">
                    <button type="button" className="underline" onClick={() => setOpenLead(lead)}>{(lead.full_name as string) || 'Open lead'}</button>
                    <RecordTags meta={meta.get(String(lead.id))} />
                  </td>
                  <td className="px-4 py-2.5 text-muted-foreground">{(lead.work_email as string) || '—'}</td>
                  <td className="px-4 py-2.5"><span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-primary/10 text-primary">{(lead.intent as string) || '—'}</span></td>
                  <td className="px-4 py-2.5 text-muted-foreground">{(lead.company as string) || '—'}</td>
                  <td className="px-4 py-2.5"><span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${statusColors[(lead.status as string) || 'new'] || 'text-muted-foreground bg-muted'}`}>{(lead.status as string) || 'new'}</span></td>
                  <td className="px-4 py-2.5">
                    <select
                      disabled={busy === lead.id}
                      value={String(lead.status || 'new')}
                      onChange={(e) => void setLeadStatus(String(lead.id), e.target.value)}
                      className="rounded border border-border bg-background px-2 py-1 text-[11px]"
                    >
                      <option value="new">new</option>
                      <option value="contacted">contacted</option>
                      <option value="qualified">qualified</option>
                      <option value="lost">lost</option>
                      <option value="converted">converted</option>
                    </select>
                  </td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">{lead.created_at ? new Date(lead.created_at as string).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <DeskPager desk={desk} />
        </div>
      )}
      {openLead ? (
        <div className="rounded-lg border border-border p-4 space-y-2 text-[13px]">
          <div className="flex justify-between gap-2">
            <h2 className="font-semibold">{String(openLead.full_name || 'Lead')}</h2>
            <button type="button" className="underline" onClick={() => setOpenLead(null)}>Close</button>
          </div>
          <p>{String(openLead.work_email || 'No email')} · {String(openLead.company || 'No company')}</p>
          <p className="text-muted-foreground">{String(openLead.intent || 'No intent')} · {String(openLead.status || 'new')}</p>
          {openLead.message ? <p>{String(openLead.message)}</p> : null}
          <a className="text-primary underline" href={`/admin/quotes/?leadId=${encodeURIComponent(String(openLead.id))}`}>
            Create quote for this lead
          </a>
          <RecordOps key={String(openLead.id)} entity="lead" id={String(openLead.id)} label={String(openLead.full_name || openLead.work_email || 'Lead')} customerEmail={String(openLead.work_email || '')} />
        </div>
      ) : null}
    </div>
  );
}

// ─── PAYMENTS ────────────────────────────────────────────────
export function PaymentsTab() {
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [proofModal, setProofModal] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedQuery = useDebouncedValue(query, 280);
  const [loadError, setLoadError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const fetchTransactions = useCallback(async (q = debouncedQuery, status = statusFilter) => {
    setLoadError('');
    const res = await adminFetch('get-transactions', { q, status, limit: 500 });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError((json as { error?: string }).error || 'Unable to load transactions');
      setTransactions([]);
    } else {
      setTransactions((json as { data?: unknown[] }).data || []);
    }
    setLoading(false);
  }, [debouncedQuery, statusFilter]);

  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const q = params?.get('q') || '';
    const status = params?.get('status') || '';
    if (q) setQuery(q);
    if (status) setStatusFilter(status);
  }, []);

  useEffect(() => {
    setLoading(true);
    void fetchTransactions(debouncedQuery, statusFilter);
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchTransactions(debouncedQuery, statusFilter);
    }, 20_000);
    const onFocus = () => { void fetchTransactions(debouncedQuery, statusFilter); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [debouncedQuery, statusFilter, fetchTransactions]);

  const handleAction = async (tx: any, action: 'approve' | 'reject') => {
    const label = action === 'approve'
      ? 'Approve this payment? This claims and fulfills the linked order.'
      : 'Reject this payment? The order stays unpaid.';
    if (!window.confirm(label)) return;
    setProcessingId(tx.id);
    const res = await adminFetch('update-transaction', {
      transactionId: tx.id,
      status: action === 'approve' ? 'approved' : 'failed',
      manualOnly: true,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError((json as { error?: string }).error || 'Transaction update failed');
      setActionMsg('');
    } else {
      setLoadError('');
      setActionMsg(action === 'approve' ? 'Payment approved. The linked order was claimed for fulfillment.' : 'Payment rejected.');
    }
    await fetchTransactions();
    setProcessingId(null);
  };

  const visible = transactions.filter((tx) => {
    if (statusFilter !== 'all' && String(tx.status || '') !== statusFilter) return false;
    const hay = `${tx.id || ''} ${tx.order_id || ''} ${tx.gateway || ''} ${tx.status || ''} ${tx.amount || ''} ${tx.customer_email || ''} ${tx.user_email || ''}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  const txStatusColors: Record<string, string> = { success: 'bg-green-500/10 text-green-500 border-green-500/20', captured: 'bg-green-500/10 text-green-500 border-green-500/20', pending: 'bg-amber-500/10 text-amber-500 border-amber-500/20', failed: 'bg-red-500/10 text-red-500 border-red-500/20', initiated: 'bg-blue-500/10 text-blue-500 border-blue-500/20', refunded: 'bg-purple-500/10 text-purple-500 border-purple-500/20' };

  const [openTx, setOpenTx] = useState<Row | null>(null);
  const desk = useDesk<Row>(visible, {
    desk: 'payments',
    date: (t) => t.created_at,
    dateLabel: 'Date',
    amount: (t) => t.amount,
    amountLabel: 'Amount',
    facets: [
      { key: 'gateway', label: 'Gateway', value: (t) => t.gateway },
      { key: 'currency', label: 'Currency', value: (t) => t.currency },
      {
        key: 'proof', label: 'Payment proof', value: (t) => (t.metadata as Row | undefined)?.proof_url,
        options: [{ value: 'yes', label: 'Has proof' }, { value: 'no', label: 'No proof' }],
        match: (t, v) => Boolean((t.metadata as Row | undefined)?.proof_url) === (v === 'yes'),
      },
    ],
    sorts: [
      { key: 'created', label: 'Date', value: (t) => toTime(t.created_at) },
      { key: 'amount', label: 'Amount', value: (t) => Number(t.amount) || 0 },
      { key: 'status', label: 'Status', value: (t) => t.status, dir: 'asc' },
      { key: 'gateway', label: 'Gateway', value: (t) => t.gateway, dir: 'asc' },
    ],
    columns: [
      { label: 'Transaction ID', value: (t) => t.id }, { label: 'Order ID', value: (t) => t.order_id },
      { label: 'Customer', value: (t) => t.customer_email || t.user_email }, { label: 'Amount', value: (t) => t.amount },
      { label: 'Currency', value: (t) => t.currency }, { label: 'Gateway', value: (t) => t.gateway },
      { label: 'Gateway reference', value: (t) => t.gateway_transaction_id }, { label: 'Status', value: (t) => t.status },
      { label: 'Date', value: (t) => t.created_at },
    ],
  });

  const retryPayment = async (tx: Row) => {
    if (!window.confirm('Create a Razorpay collection link for this order?')) return;
    setProcessingId(String(tx.id));
    const r = await opsCall<{ shortUrl?: string }>('retry-failed-payment', { transactionId: tx.id, orderId: tx.order_id });
    setProcessingId(null);
    setActionMsg(r.ok ? `Collection link created · ${r.data.shortUrl || ''}` : r.error);
  };

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50 gap-3 flex-wrap">
        <div><h1 className="text-xl font-semibold text-foreground">Transaction Ledger</h1><p className="text-[13px] text-muted-foreground mt-1">Staff ledger from both payment tables. Approve still claims and fulfills the order.</p></div>
        <button type="button" onClick={() => void fetchTransactions()} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[13px] font-medium">Refresh</button>
      </div>
      <DeskToolbar
        desk={desk} query={query} onQuery={setQuery} placeholder="Search order, email, gateway, status, or amount"
        status={statusFilter} onStatus={setStatusFilter} statuses={['pending', 'initiated', 'approved', 'captured', 'success', 'failed', 'refunded']}
        presets={[
          { label: 'All' }, { label: 'Pending', status: 'pending' }, { label: 'Failed', status: 'failed' },
          { label: 'Today', filters: { range: 'today' } }, { label: 'With proof', filters: { facets: { proof: 'yes' } } },
        ]}
      />
      {loadError && <p className="text-[13px] text-red-400">{loadError}</p>}
      {actionMsg && <p role="status" className="text-[13px] text-foreground break-all">{actionMsg}</p>}
      {loadError ? null : desk.filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5"><Wallet className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" /><p className="text-[13px] text-muted-foreground">No transactions match this filter.</p></div>
      ) : (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
              <th className="px-4 py-2 font-medium">Order Ref</th><th className="px-4 py-2 font-medium text-right">Amount</th><th className="px-4 py-2 font-medium">Gateway</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium text-right">Timestamp</th><th className="px-4 py-2 font-medium text-center">Proof</th><th className="px-4 py-2 font-medium text-center">Actions</th>
            </tr></thead>
            <tbody className="text-[12px]">
              {(desk.visible as any[] /* merged ledger rows */).map((tx) => (
                <tr key={tx.id} className="border-b border-border/30 hover:bg-muted/10 transition-colors last:border-0">
                  <td className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">
                    <button type="button" className="underline" onClick={() => setOpenTx(tx)}>{tx.order_id ? (tx.order_id as string).slice(0, 8).toUpperCase() : String(tx.id).slice(0, 8)}</button>
                    {tx.customer_email || tx.user_email ? <span className="block font-sans text-[10.5px]">{tx.customer_email || tx.user_email}</span> : null}
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium text-foreground">Rs {Number(tx.amount).toLocaleString('en-IN')}</td>
                  <td className="px-4 py-2.5"><span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-muted text-muted-foreground capitalize">{tx.gateway || '—'}</span></td>
                  <td className="px-4 py-2.5"><span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${txStatusColors[tx.status] || txStatusColors.initiated}`}>{tx.status}</span></td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">{new Date(tx.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-2.5 text-center">{tx.metadata?.proof_url ? <button onClick={() => setProofModal(tx.metadata.proof_url)} className="text-[11px] text-primary hover:underline font-medium">View</button> : '—'}</td>
                  <td className="px-4 py-2.5 text-center">
                    {(tx.status === 'pending' || tx.status === 'initiated') ? (
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => handleAction(tx, 'approve')} disabled={processingId === tx.id} className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-green-500/10 text-green-600 hover:bg-green-500/20 disabled:opacity-50 transition-colors">Approve</button>
                        <button onClick={() => handleAction(tx, 'reject')} disabled={processingId === tx.id} className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-red-500/10 text-red-600 hover:bg-red-500/20 disabled:opacity-50 transition-colors">Reject</button>
                      </div>
                    ) : tx.status === 'failed' && tx.order_id ? (
                      <button type="button" onClick={() => void retryPayment(tx)} disabled={processingId === tx.id} className="px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 disabled:opacity-50">Collection link</button>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <DeskPager desk={desk} />
        </div>
      )}
      {openTx ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[13px]">
            <h2 className="font-semibold">Transaction {String(openTx.id).slice(0, 8)}</h2>
            <button type="button" className="underline" onClick={() => setOpenTx(null)}>Close</button>
          </div>
          <RecordOps key={String(openTx.id)} entity="payment" id={String(openTx.id)} label={`Payment ${String(openTx.id).slice(0, 8)}`}
            customerEmail={String(openTx.customer_email || openTx.user_email || '')} userId={String(openTx.user_id || '')}
            links={openTx.order_id ? [{ href: `/admin/orders/?q=${encodeURIComponent(String(openTx.order_id))}`, label: 'Order' }] : []} />
        </div>
      ) : null}
      {proofModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/90 backdrop-blur-md p-4" onClick={() => setProofModal(null)}>
          <div className="max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <div className="bg-[#0a0a0a] border border-hairline shadow-2xl rounded-3xl p-6">
              <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-semibold text-white">Payment Proof</h3><button onClick={() => setProofModal(null)} className="p-2 rounded-lg hover:bg-ink-surface-2 text-white"><XIcon className="h-5 w-5" /></button></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img 
                src={proofModal} 
                alt="Payment proof" 
                className="w-full rounded-xl" 
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                  const parent = (e.target as HTMLImageElement).parentElement;
                  if (parent && !parent.querySelector('a')) {
                    const link = document.createElement('a');
                    link.href = proofModal;
                    link.target = "_blank";
                    link.rel = "noreferrer";
                    link.className = "text-sm text-signal hover:underline";
                    link.innerText = "View Payment Proof (Image failed to load)";
                    parent.appendChild(link);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PAYMENT SETTINGS ────────────────────────────────────────
export function PaymentSettingsTab({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [secretDirty, setSecretDirty] = useState(false);
  const [webhookDirty, setWebhookDirty] = useState(false);
  const [stripeSecretDirty, setStripeSecretDirty] = useState(false);
  const [stripeWebhookDirty, setStripeWebhookDirty] = useState(false);

  const fetchSettings = async () => {
    setLoading(true);
    setLoadError('');
    const res = await adminFetch('get-payment-settings');
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setSettings((data as { settings?: Record<string, unknown> }).settings || {});
      setSecretDirty(false);
      setWebhookDirty(false);
      setStripeSecretDirty(false);
      setStripeWebhookDirty(false);
    } else {
      setSettings(null);
      setLoadError((data as { error?: string }).error || 'Payment settings could not be loaded');
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchSettings();
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    const mode = settings.razorpay_mode === 'live' ? 'live' : 'sandbox';
    const keyId = String(settings.razorpay_key_id || '').trim();
    if (settings.razorpay_enabled && keyId) {
      if (mode === 'live' && !keyId.startsWith('rzp_live_')) {
        showToast('error', 'Live mode requires a Key ID starting with rzp_live_');
        return;
      }
      if (mode === 'sandbox' && !keyId.startsWith('rzp_test_')) {
        showToast('error', 'Test/sandbox mode requires a Key ID starting with rzp_test_');
        return;
      }
    }
    setSaving(true);
    const payload = {
      ...settings,
      razorpay_mode: mode,
      // Omit blank secrets so server preserves existing values
      razorpay_key_secret: secretDirty ? settings.razorpay_key_secret : '',
      razorpay_webhook_secret: webhookDirty ? settings.razorpay_webhook_secret : '',
      stripe_secret_key: stripeSecretDirty ? settings.stripe_secret_key : '',
      stripe_webhook_secret: stripeWebhookDirty ? settings.stripe_webhook_secret : '',
      bank_details: {
        account_name: settings.bank_details?.account_name || settings.bank_account_name || '',
        account_number: settings.bank_details?.account_number || settings.bank_account_number || '',
        ifsc: settings.bank_details?.ifsc || settings.bank_ifsc || '',
        bank_name: settings.bank_details?.bank_name || settings.bank_name || '',
      },
    };
    delete payload._health;
    delete payload.razorpay_key_secret_configured;
    delete payload.razorpay_key_secret_last4;
    delete payload.razorpay_webhook_secret_configured;
    delete payload.razorpay_webhook_secret_last4;
    delete payload.stripe_secret_key_configured;
    delete payload.stripe_webhook_secret_configured;

    const res = await adminFetch('save-payment-settings', { settings: payload });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.settings) setSettings(data.settings);
      setSecretDirty(false);
      setWebhookDirty(false);
      setStripeSecretDirty(false);
      setStripeWebhookDirty(false);
      showToast('success', 'Payment settings saved — checkout will use these credentials');
      void fetchSettings();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', err.error || 'Save failed');
    }
    setSaving(false);
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { showToast('error', 'QR image too large. Max 2MB.'); return; }
    setUploadingQr(true);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop();
      const fileName = `custom-qr-${Date.now()}.${ext}`;
      const { data, error } = await supabase.storage.from('qr-uploads').upload(fileName, file, { cacheControl: '3600', upsert: true });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from('qr-uploads').getPublicUrl(data.path);
      setSettings({ ...settings, custom_qr_image_url: urlData.publicUrl });
      showToast('success', 'Custom QR uploaded. Click Save to apply.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingQr(false);
    }
  };

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  if (loadError || !settings) {
    return (
      <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-3 text-sm text-red-400 space-y-2">
        <p>{loadError || 'Payment settings could not be loaded'}</p>
        <button type="button" className="underline" onClick={() => void fetchSettings()}>Retry</button>
      </div>
    );
  }

  const health = settings._health || {};
  const razorpayStatus = health.razorpay_ready
    ? `Live for checkout (${health.credential_source === 'env' ? 'env bootstrap' : 'admin DB'})`
    : settings.razorpay_enabled
      ? 'Enabled but incomplete keys'
      : 'Disabled';

  return (
    <div className="w-full max-w-5xl space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Payment Gateways</h1>
          <p className="text-[13px] text-muted-foreground mt-1">Admin panel is the operational source of truth; Coolify env is bootstrap only when DB keys are empty</p>
        </div>
        <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-[12px] font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors">
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
          Save Changes
        </button>
      </div>

      <div className="rounded-xl border border-border/60 bg-muted/10 p-4 space-y-3 text-[12px]">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Who can pay</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div><p className="font-medium text-foreground">Account owner</p><p className="text-muted-foreground">Checkout, wallet top-up, invoice pay, UPI or bank proof.</p></div>
          <div><p className="font-medium text-foreground">Billing or operator seat</p><p className="text-muted-foreground">Pays the owner wallet and owner invoices. No second invoice is created.</p></div>
          <div><p className="font-medium text-foreground">Viewer seat</p><p className="text-muted-foreground">Reads invoices. Payment stays with the owner or a billing seat.</p></div>
          <div><p className="font-medium text-foreground">Reseller</p><p className="text-muted-foreground">Wholesale credit, or the customer completes Razorpay checkout.</p></div>
          <div><p className="font-medium text-foreground">Partner</p><p className="text-muted-foreground">Delivery work is billed through the customer order and invoice desks.</p></div>
          <div><p className="font-medium text-foreground">Staff</p><p className="text-muted-foreground">Collect invoice, approve UPI/bank proof, issue wallet credit, refund.</p></div>
        </div>
        <p className="text-muted-foreground">
          Invoice collection uses the wallet first, including a partial wallet debit, then a Razorpay payment link for the remainder.
          {' '}<a href="/admin/billing/" className="underline">Billing</a>
          {' · '}<a href="/admin/invoices/" className="underline">Invoices</a>
          {' · '}<a href="/admin/payments/" className="underline">Payment proofs</a>
        </p>
      </div>

      <div className="rounded-xl border border-border/60 bg-muted/10 p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[12px]">
        <div>
          <p className="text-muted-foreground text-[10px] uppercase tracking-wider mb-1">Razorpay checkout</p>
          <p className={`font-medium ${health.razorpay_ready ? 'text-green-500' : 'text-amber-500'}`}>{razorpayStatus}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-[10px] uppercase tracking-wider mb-1">Mode / key match</p>
          <p className={`font-medium ${health.mode_matches_key !== false ? 'text-foreground' : 'text-red-500'}`}>
            {health.mode_matches_key === false ? 'Mismatch — fix Key ID or mode' : `${settings.razorpay_mode || 'sandbox'} OK`}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground text-[10px] uppercase tracking-wider mb-1">Webhook secret</p>
          <p className="font-medium">{health.webhook_configured ? 'Configured' : 'Missing (verify still works; webhook needs it)'}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-[10px] uppercase tracking-wider mb-1">Last Razorpay order</p>
          <p className="font-medium">{health.last_razorpay_payment_at ? new Date(health.last_razorpay_payment_at).toLocaleString() : 'None yet'}</p>
        </div>
      </div>

      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20"><CreditCard className="h-5 w-5 text-blue-500" /></div><div><h3 className="font-semibold">Razorpay</h3><p className="text-xs text-zinc-500">{settings.razorpay_key_secret_configured || settings.razorpay_key_id ? razorpayStatus : 'Not configured'}</p></div></div>
          <ToggleSwitch checked={!!settings.razorpay_enabled} onChange={(v) => setSettings({ ...settings, razorpay_enabled: v })} />
        </div>
        {settings.razorpay_enabled && (
          <div className="space-y-4 mt-4 pt-4 border-t border-border">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Mode</label>
              <div className="flex gap-2">
                {(['sandbox', 'live'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSettings({ ...settings, razorpay_mode: mode })}
                    className={`px-4 py-2 rounded-xl text-sm font-medium capitalize ${settings.razorpay_mode === mode ? 'v4-btn-primary rounded-btn' : 'liquid-glass'}`}
                  >
                    {mode === 'sandbox' ? 'Test' : 'Live'}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Test keys start with <span className="font-mono">rzp_test_</span>; live keys with <span className="font-mono">rzp_live_</span>.
              </p>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Key ID</label>
              <input
                type="text"
                value={settings.razorpay_key_id || ''}
                onChange={(e) => setSettings({ ...settings, razorpay_key_id: e.target.value })}
                placeholder={settings.razorpay_mode === 'live' ? 'rzp_live_xxxxxxxxxxxx' : 'rzp_test_xxxxxxxxxxxx'}
                className="input-base font-mono"
                autoComplete="off"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">
                Key Secret
                {settings.razorpay_key_secret_configured && !secretDirty && (
                  <span className="ml-2 text-[11px] font-normal text-green-500">
                    configured{settings.razorpay_key_secret_last4 ? ` · …${settings.razorpay_key_secret_last4}` : ''}
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  value={secretDirty ? (settings.razorpay_key_secret || '') : ''}
                  onChange={(e) => {
                    setSecretDirty(true);
                    setSettings({ ...settings, razorpay_key_secret: e.target.value });
                  }}
                  placeholder={settings.razorpay_key_secret_configured && !secretDirty ? '•••••••••••••••• (leave blank to keep)' : 'Enter key secret'}
                  className="input-base font-mono pr-10"
                  autoComplete="new-password"
                />
                <button type="button" onClick={() => setShowSecret(!showSecret)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-foreground">
                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">
                Webhook Secret
                {settings.razorpay_webhook_secret_configured && !webhookDirty && (
                  <span className="ml-2 text-[11px] font-normal text-green-500">
                    configured{settings.razorpay_webhook_secret_last4 ? ` · …${settings.razorpay_webhook_secret_last4}` : ''}
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showWebhookSecret ? 'text' : 'password'}
                  value={webhookDirty ? (settings.razorpay_webhook_secret || '') : ''}
                  onChange={(e) => {
                    setWebhookDirty(true);
                    setSettings({ ...settings, razorpay_webhook_secret: e.target.value });
                  }}
                  placeholder={settings.razorpay_webhook_secret_configured && !webhookDirty ? '•••••••••••••••• (leave blank to keep)' : 'whsec_… from Razorpay dashboard'}
                  className="input-base font-mono pr-10"
                  autoComplete="new-password"
                />
                <button type="button" onClick={() => setShowWebhookSecret(!showWebhookSecret)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-foreground">
                  {showWebhookSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Endpoint: <span className="font-mono">/api/webhooks/razorpay</span> · events: payment.captured, payment.failed
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20"><CreditCard className="h-5 w-5 text-indigo-500" /></div><div><h3 className="font-semibold">Stripe (optional MoR · INR)</h3><p className="text-xs text-zinc-500">{settings.stripe_enabled ? 'Enabled when sk_ key present' : 'Off — Razorpay remains primary'}</p></div></div>
          <ToggleSwitch checked={!!settings.stripe_enabled} onChange={(v) => setSettings({ ...settings, stripe_enabled: v })} />
        </div>
        <p className="text-sm text-muted-foreground mb-3">
          Settlement stays INR. Stripe uses PaymentIntents; webhook <span className="font-mono text-xs">/api/webhooks/stripe</span> claims the same fulfillment path as Razorpay.
        </p>
        <div className="space-y-4 mt-2 pt-4 border-t border-border">
          <div><label className="text-sm font-medium mb-1.5 block">Publishable Key</label><input type="text" value={settings.stripe_publishable_key || ''} onChange={(e) => setSettings({ ...settings, stripe_publishable_key: e.target.value })} placeholder="pk_live_… or pk_test_…" className="input-base font-mono" autoComplete="off" /></div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              Secret Key
              {settings.stripe_secret_key_configured && (
                <span className="ml-2 text-[11px] font-normal text-green-500">configured (leave blank to keep)</span>
              )}
            </label>
            <input
              type="password"
              value={stripeSecretDirty ? (settings.stripe_secret_key || '') : ''}
              onChange={(e) => {
                setStripeSecretDirty(true);
                setSettings({ ...settings, stripe_secret_key: e.target.value });
              }}
              placeholder={settings.stripe_secret_key_configured && !stripeSecretDirty ? '•••••••• (leave blank to keep)' : 'sk_live_… or sk_test_…'}
              className="input-base font-mono"
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              Webhook Secret
              {settings.stripe_webhook_secret_configured && (
                <span className="ml-2 text-[11px] font-normal text-green-500">configured (leave blank to keep)</span>
              )}
            </label>
            <input
              type="password"
              value={stripeWebhookDirty ? (settings.stripe_webhook_secret || '') : ''}
              onChange={(e) => {
                setStripeWebhookDirty(true);
                setSettings({ ...settings, stripe_webhook_secret: e.target.value });
              }}
              placeholder={settings.stripe_webhook_secret_configured && !stripeWebhookDirty ? '•••••••• (leave blank to keep)' : 'whsec_…'}
              className="input-base font-mono"
              autoComplete="new-password"
            />
          </div>
        </div>
      </div>

      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-500/10 border border-green-500/20"><QrCode className="h-5 w-5 text-green-500" /></div><div><h3 className="font-semibold">UPI / Manual QR</h3><p className="text-xs text-zinc-500">Dynamic UPI QR with manual verification</p></div></div>
          <ToggleSwitch checked={settings.upi_enabled} onChange={(v) => setSettings({ ...settings, upi_enabled: v })} />
        </div>
        {settings.upi_enabled && (
          <div className="space-y-4 mt-4 pt-4 border-t border-border">
            <div className="grid sm:grid-cols-2 gap-4">
              <div><label className="text-sm font-medium mb-1.5 block">UPI ID</label><input type="text" value={settings.upi_id || ''} onChange={(e) => setSettings({ ...settings, upi_id: e.target.value })} placeholder="business@axisbank" className="input-base font-mono" /></div>
              <div><label className="text-sm font-medium mb-1.5 block">Display Name</label><input type="text" value={settings.upi_display_name || ''} onChange={(e) => setSettings({ ...settings, upi_display_name: e.target.value })} placeholder="ELSxGlobal" className="input-base" /></div>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Custom QR Image (overrides dynamic QR)</label>
              {settings.custom_qr_image_url ? (
                <div className="flex items-center gap-4"><div className="w-24 h-24 rounded-xl overflow-hidden bg-white border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={settings.custom_qr_image_url} alt="Custom QR" className="w-full h-full object-contain" /></div><button onClick={() => { if (!window.confirm('Remove the custom QR image? Checkout will fall back to the dynamic UPI QR after Save.')) return; setSettings({ ...settings, custom_qr_image_url: '' }); }} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-red-500 hover:bg-red-500/10"><Trash2 className="h-4 w-4" />Remove</button></div>
              ) : (
                <label className="flex flex-col items-center justify-center w-full h-32 rounded-xl border-2 border-dashed border-border hover:border-primary/50 cursor-pointer transition-colors"><div className="flex flex-col items-center gap-2">{uploadingQr ? <Loader2 className="h-6 w-6 animate-spin text-signal" /> : <Upload className="h-6 w-6 text-zinc-500" />}<span className="text-xs text-zinc-500">{uploadingQr ? 'Uploading...' : 'Upload custom QR (PNG/JPEG, max 2MB)'}</span></div><input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" disabled={uploadingQr} /></label>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20"><Building2 className="h-5 w-5 text-amber-500" /></div><div><h3 className="font-semibold">Bank Transfer</h3><p className="text-xs text-zinc-500">Manual bank transfer with proof upload</p></div></div>
          <ToggleSwitch checked={settings.bank_transfer_enabled} onChange={(v) => setSettings({ ...settings, bank_transfer_enabled: v })} />
        </div>
        {settings.bank_transfer_enabled && (
          <div className="grid sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-border">
            <div><label className="text-sm font-medium mb-1.5 block">Account Name</label><input type="text" value={settings.bank_details?.account_name || settings.bank_account_name || ''} onChange={(e) => setSettings({ ...settings, bank_account_name: e.target.value, bank_details: { ...settings.bank_details, account_name: e.target.value } })} placeholder="ELSxGlobal Pvt Ltd" className="input-base" /></div>
            <div><label className="text-sm font-medium mb-1.5 block">Account Number</label><input type="text" value={settings.bank_details?.account_number || settings.bank_account_number || ''} onChange={(e) => setSettings({ ...settings, bank_account_number: e.target.value, bank_details: { ...settings.bank_details, account_number: e.target.value } })} placeholder="0000000000000000" className="input-base font-mono" /></div>
            <div><label className="text-sm font-medium mb-1.5 block">IFSC Code</label><input type="text" value={settings.bank_details?.ifsc || settings.bank_ifsc || ''} onChange={(e) => setSettings({ ...settings, bank_ifsc: e.target.value, bank_details: { ...settings.bank_details, ifsc: e.target.value } })} placeholder="AXIS0000000" className="input-base font-mono" /></div>
            <div><label className="text-sm font-medium mb-1.5 block">Bank Name</label><input type="text" value={settings.bank_details?.bank_name || settings.bank_name || ''} onChange={(e) => setSettings({ ...settings, bank_name: e.target.value, bank_details: { ...settings.bank_details, bank_name: e.target.value } })} placeholder="Axis Bank" className="input-base" /></div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── SITE SETTINGS ──────────────────────────────────────────
export function SiteSettingsTab({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  const fetchSettings = async () => {
    setLoading(true);
    setLoadError('');
    const res = await adminFetch('get-site-settings');
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings || {});
    } else {
      const data = await res.json().catch(() => ({}));
      setLoadError((data as { error?: string }).error || 'Site settings could not be loaded');
      setSettings(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchSettings();
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    const res = await adminFetch('save-site-settings', { settings });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      showToast('success', 'Site settings saved');
      if ((body as { settings?: Record<string, unknown> }).settings) {
        setSettings((body as { settings: Record<string, unknown> }).settings);
      } else {
        await fetchSettings();
      }
    } else {
      showToast('error', (body as { error?: string }).error || 'Save failed');
    }
    setSaving(false);
  };

  if (loading) return <div className="flex items-center justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-signal" /></div>;
  if (loadError || !settings) {
    return (
      <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-3 text-sm text-red-400 space-y-2">
        <p>{loadError || 'Site settings could not be loaded'}</p>
        <button type="button" className="underline" onClick={() => void fetchSettings()}>Retry</button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl">
      <div className="flex items-center justify-between mb-6"><div><h1 className="text-2xl font-semibold tracking-tight text-white">Site Settings</h1><p className="text-sm text-zinc-500">Organization metadata and trust badge management. Public contact phones and emails stay on the contact registry.</p></div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void fetchSettings()} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px]">Refresh</button>
          <Settings className="h-6 w-6 text-signal" />
        </div>
      </div>
      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <h3 className="font-semibold mb-2">Live public preview</h3>
        <p className="text-xs text-zinc-500 mb-3">Verified + Display badges appear on the marketing footer, VaultHost footer, and checkout after Save.</p>
        <p className="text-sm font-medium">{settings.org_name || 'Organization name'}</p>
        <p className="text-xs text-zinc-500">{settings.tagline || 'Tagline appears here'}</p>
        <p className="text-xs text-zinc-500 mt-2">Public contact stays {CONTACT.email.support} · {CONTACT.phone.primary}</p>
        <p className="text-xs mt-2">{settings.new_customer_purchases_open === false ? 'New customer purchases are paused.' : 'New customer purchases are open.'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {publicTrustBadges(settings.trust_badges).map((badge) => (
            <span key={badge.id} className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-[11px]">{badge.name}</span>
          ))}
          {publicTrustBadges(settings.trust_badges).length === 0 ? <span className="text-xs text-zinc-500">No public badges yet.</span> : null}
        </div>
      </div>
      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="font-semibold">New customer purchases</h3>
            <p className="text-xs text-zinc-500 mt-1">Accounts can still be created. When this is off, a first purchase stops with a “not onboarding right now” message. Customers who already paid can buy again.</p>
          </div>
          <ToggleSwitch
            checked={settings.new_customer_purchases_open !== false}
            onChange={(v) => setSettings({ ...settings, new_customer_purchases_open: v })}
          />
        </div>
      </div>
      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <h3 className="font-semibold mb-4">Organization Metadata</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="text-sm font-medium mb-1.5 block">Organization Name</label><input type="text" value={settings.org_name || ''} onChange={(e) => setSettings({ ...settings, org_name: e.target.value })} className="input-base" /></div>
          <div><label className="text-sm font-medium mb-1.5 block">Tagline</label><input type="text" value={settings.tagline || ''} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className="input-base" /></div>
          <div><label className="text-sm font-medium mb-1.5 block">Support Email</label><input type="email" value={settings.support_email || ''} onChange={(e) => setSettings({ ...settings, support_email: e.target.value })} className="input-base" /></div>
          <div><label className="text-sm font-medium mb-1.5 block">Support Phone</label><input type="text" value={settings.support_phone || ''} onChange={(e) => setSettings({ ...settings, support_phone: e.target.value })} className="input-base" /></div>
        </div>
      </div>
      <div className="v4-panel bg-zinc-900/50 rounded-2xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4"><div><h3 className="font-semibold">Trust Badges</h3><p className="text-xs text-zinc-500">Only badges with Verified + Display enabled appear on the public site</p></div><button onClick={() => setSettings({ ...settings, trust_badges: [...(settings.trust_badges || []), { id: `badge-${Date.now()}`, name: 'New Badge', logo_url: '', verify_url: '', verified: false, display: false }] })} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl v4-panel rounded-btn text-sm"><Plus className="h-4 w-4" />Add Badge</button></div>
        <div className="space-y-3">
          {(settings.trust_badges || []).map((badge: any, idx: number) => (
            <div key={badge.id} className="v4-panel rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">{badge.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={badge.logo_url} alt={badge.name} className="h-6 w-6 object-contain" />
                ) : <BadgeCheck className="h-5 w-5 text-signal" />}</div><input type="text" value={badge.name} onChange={(e) => { const badges = [...settings.trust_badges]; badges[idx] = { ...badges[idx], name: e.target.value }; setSettings({ ...settings, trust_badges: badges }); }} className="px-3 py-1.5 rounded-lg bg-background border border-border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20" /></div>
                <button onClick={() => { if (!window.confirm(`Remove badge "${badge.name}"? Save to publish the change.`)) return; const badges = [...settings.trust_badges]; badges.splice(idx, 1); setSettings({ ...settings, trust_badges: badges }); }} className="p-2 rounded-lg text-red-500 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 mb-3">
                <input type="text" value={badge.logo_url || ''} onChange={(e) => { const badges = [...settings.trust_badges]; badges[idx] = { ...badges[idx], logo_url: e.target.value }; setSettings({ ...settings, trust_badges: badges }); }} placeholder="Logo URL" className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20" />
                <input type="text" value={badge.verify_url || ''} onChange={(e) => { const badges = [...settings.trust_badges]; badges[idx] = { ...badges[idx], verify_url: e.target.value }; setSettings({ ...settings, trust_badges: badges }); }} placeholder="Verification URL" className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm"><ToggleSwitch checked={badge.verified} onChange={(v) => { const badges = [...settings.trust_badges]; badges[idx] = { ...badges[idx], verified: v }; setSettings({ ...settings, trust_badges: badges }); }} small />Verified</label>
                <label className="flex items-center gap-2 text-sm"><ToggleSwitch checked={badge.display} onChange={(v) => { const badges = [...settings.trust_badges]; badges[idx] = { ...badges[idx], display: v }; setSettings({ ...settings, trust_badges: badges }); }} small />Display on site</label>
                {badge.verify_url && <a href={badge.verify_url} target="_blank" rel="noopener noreferrer" className="ml-auto text-xs text-signal hover:underline flex items-center gap-1">Verify <ExternalLink className="h-3 w-3" /></a>}
              </div>
            </div>
          ))}
          {(!settings.trust_badges || settings.trust_badges.length === 0) && <p className="text-sm text-zinc-500 text-center py-8">No trust badges configured.</p>}
        </div>
      </div>
      <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl v4-btn-primary rounded-btn font-medium text-sm hover:bg-primary/90 disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save Site Settings</button>
    </div>
  );
}

// ─── EMAIL LOG ───────────────────────────────────────────────
export function EmailLogTab() {
  const [emails, setEmails] = useState<any[]>([]);
  const [outbox, setOutbox] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [actionMsg, setActionMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [mailStatus, setMailStatus] = useState<{
    appTransportReady?: boolean;
    smtpHostSet?: boolean;
    resendSet?: boolean;
    queued?: number;
    dead?: number;
    authServiceNote?: string;
    configureHref?: string;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchEmails = async () => {
    setLoading(true);
    setLoadError(null);
    // Service-role path — browser RLS on email_log requires admin_users row and often returns [].
    const res = await adminFetch('get-email-log');
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError((body as { error?: string }).error || `Failed to load email log (${res.status})`);
      setEmails([]);
      setOutbox([]);
    } else {
      setEmails((body as { data?: unknown[] }).data || []);
      setOutbox((body as { outbox?: unknown[] }).outbox || []);
      setMailStatus((body as { mail?: typeof mailStatus }).mail || null);
    }
    setLoading(false);
  };

  const runMailAction = async (action: string, payload: Record<string, unknown> = {}) => {
    setBusy(action);
    setActionMsg('');
    const res = await adminFetch(action, payload);
    const body = await res.json().catch(() => ({}));
    setBusy('');
    if (!res.ok) {
      setActionMsg((body as { error?: string }).error || `${action} failed`);
      return;
    }
    setActionMsg((body as { message?: string }).message || 'Done');
    await fetchEmails();
  };

  useEffect(() => {
    void fetchEmails();
  }, []);

  const emailStatusColors: Record<string, string> = { sent: 'text-green-500 bg-green-500/10 border-green-500/20', logged: 'text-blue-500 bg-blue-500/10 border-blue-500/20', failed: 'text-red-500 bg-red-500/10 border-red-500/20' };
  const filtered = emails.filter((e) => { const matchSearch = !search || e.subject?.toLowerCase().includes(search.toLowerCase()) || e.recipient?.toLowerCase().includes(search.toLowerCase()); const matchStatus = statusFilter === 'all' || e.status === statusFilter; return matchSearch && matchStatus; });

  if (loading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Email Audit Log</h1>
          <p className="text-[13px] text-muted-foreground mt-1">Outbound email notification history (app service)</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={Boolean(busy)} onClick={() => void runMailAction('send-test-mail')} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px] hover:bg-muted/40">
            Send test to me
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={() => { if (!window.confirm('Drain up to 50 queued emails now?')) return; void runMailAction('drain-mail-outbox'); }} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px] hover:bg-muted/40">
            Drain outbox
          </button>
          <button type="button" onClick={() => void fetchEmails()} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[12px] hover:bg-muted/40">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>
      {actionMsg && <p className="text-[13px] text-muted-foreground">{actionMsg}</p>}

      {mailStatus && (
        <div className={`rounded-md border px-3 py-2 text-[13px] ${mailStatus.appTransportReady ? 'border-green-500/30 bg-green-500/10 text-green-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-200'}`}>
          {mailStatus.appTransportReady
            ? 'App mail transport is configured (SMTP and/or Resend).'
            : 'App mail transport is not configured — notifications will stay empty until SMTP_HOST or RESEND_API_KEY is set.'}
          {' '}
          SMTP: {mailStatus.smtpHostSet ? 'yes' : 'no'} · Resend: {mailStatus.resendSet ? 'yes' : 'no'}
          {typeof mailStatus.queued === 'number' ? ` · queued/failed ${mailStatus.queued}` : ''}
          {typeof mailStatus.dead === 'number' ? ` · dead ${mailStatus.dead}` : ''}.
          {' '}
          {mailStatus.authServiceNote}
          {' '}
          <a href={mailStatus.configureHref || '/admin/settings-platform/'} className="underline">Email &amp; API settings</a>
        </div>
      )}

      {loadError && (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-[13px] text-red-400">{loadError}</div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1"><Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" /><input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter by subject or recipient..." className="w-full pl-8 pr-3 py-1.5 rounded-md bg-background border border-border text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" /></div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 rounded-md bg-background border border-border text-[13px] focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all text-foreground w-[160px]"><option value="all">All Statuses</option><option value="sent">Sent</option><option value="logged">Logged</option><option value="failed">Failed</option></select>
      </div>
      {outbox.length > 0 && (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden">
          <div className="px-4 py-2 border-b border-border/50 text-[12px] font-medium">Outbox</div>
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
              <th className="px-4 py-2 font-medium">Recipient</th><th className="px-4 py-2 font-medium">Subject</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Attempts</th><th className="px-4 py-2 font-medium text-right">Action</th>
            </tr></thead>
            <tbody className="text-[12px]">
              {outbox.map((e) => (
                <tr key={e.id} className="border-b border-border/30 last:border-0">
                  <td className="px-4 py-2.5 truncate max-w-[180px] text-muted-foreground">{e.recipient}</td>
                  <td className="px-4 py-2.5 font-medium truncate max-w-[260px]">{e.subject}</td>
                  <td className="px-4 py-2.5">{e.status}{e.last_error ? ` · ${e.last_error}` : ''}</td>
                  <td className="px-4 py-2.5">{e.attempts}</td>
                  <td className="px-4 py-2.5 text-right">
                    {e.status !== 'sent' && (
                      <button type="button" className="underline text-xs" disabled={Boolean(busy)} onClick={() => void runMailAction('retry-mail-outbox', { outboxId: e.id })}>
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5">
          <Send className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-[13px] text-muted-foreground">No emails logged yet.</p>
          <p className="text-[11px] text-muted-foreground mt-2 max-w-md mx-auto">
            App notifications write here after send attempts. Auth OTP/recovery mail is owned by GoTrue and will not appear until SMTP is set on the auth container.
          </p>
        </div>
      ) : (
        <div className="rounded-lg bg-background border border-border shadow-sm overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-border/50 bg-muted/20 text-[10px] text-muted-foreground uppercase tracking-wider">
              <th className="px-4 py-2 font-medium">Recipient</th><th className="px-4 py-2 font-medium">Subject</th><th className="px-4 py-2 font-medium">Template</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium text-right">Timestamp</th>
            </tr></thead>
            <tbody className="text-[12px]">
              {filtered.map((e) => (
                <tr key={e.id} className="border-b border-border/30 hover:bg-muted/10 transition-colors last:border-0">
                  <td className="px-4 py-2.5 truncate max-w-[180px] text-muted-foreground">{e.recipient}</td>
                  <td className="px-4 py-2.5 font-medium text-foreground truncate max-w-[260px]">{e.subject}</td>
                  <td className="px-4 py-2.5"><span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-muted text-muted-foreground">{e.template || '—'}</span></td>
                  <td className="px-4 py-2.5"><span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${emailStatusColors[e.status] || emailStatusColors.logged}`}>{e.status}</span></td>
                  <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">{new Date(e.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </div>
  );
}

// ─── SHARED ──────────────────────────────────────────────────
export function ToggleSwitch({ checked, onChange, small }: { checked: boolean; onChange: (v: boolean) => void; small?: boolean }) {
  return <button type="button" onClick={() => onChange(!checked)} className={`relative flex items-center ${small ? 'h-5 w-9' : 'h-6 w-11'} rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-muted'}`}><span className={`absolute left-0.5 ${small ? 'h-4 w-4' : 'h-5 w-5'} rounded-full bg-white shadow transition-transform ${checked ? (small ? 'translate-x-4' : 'translate-x-5') : 'translate-x-0'}`} /></button>;
}






