'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminUserPicker } from '../components/AdminUserPicker';
import { getActivePlans } from '@/lib/platform/plan-registry';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { usePlatformBus } from '@/hooks/use-platform-bus';
import { AdminListToolbar } from '@/components/admin/AdminListToolbar';

type Quote = {
  id: string;
  quote_number: string;
  lead_id?: string | null;
  user_id?: string | null;
  status: string;
  plan_id?: string | null;
  billing_cycle?: string | null;
  amount_paise?: number;
  tax_paise?: number;
  total_paise?: number;
  discount_paise?: number;
  billing_country?: string | null;
  tax_profile?: string | null;
  valid_until?: string | null;
  notes?: string | null;
  customer_email?: string | null;
  customer_name?: string | null;
  checkout_order_id?: string | null;
  version?: number;
};

type Line = { description: string; quantity: string; unitInr: string };
type Lead = { id: string; email?: string | null; name?: string | null; company?: string | null; work_email?: string | null; full_name?: string | null };

const emptyLine = (): Line => ({ description: '', quantity: '1', unitInr: '' });

export default function AdminQuotesPage() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedQuery = useDebouncedValue(query, 280);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Quote | null>(null);
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [edit, setEdit] = useState({
    notes: '',
    discountInr: '',
    customerEmail: '',
    customerName: '',
    billingCountry: '',
    buyerGstin: '',
  });
  const [form, setForm] = useState({
    planId: 'vps-standard',
    billingCycle: 'monthly',
    leadId: '',
    userId: '',
    notes: '',
    amountInr: '',
    discountInr: '',
    billingCountry: '',
    buyerGstin: '',
    customerEmail: '',
    customerName: '',
    send: false,
    lines: [emptyLine()] as Line[],
  });

  const load = useCallback(async () => {
    const [quoteRes, leadRes] = await Promise.all([
      adminFetch('list-sales-quotes', { q: debouncedQuery, status: statusFilter, limit: 500 }),
      adminFetch('get-leads', { limit: 200 }),
    ]);
    const quoteJson = await quoteRes.json().catch(() => ({}));
    const leadJson = await leadRes.json().catch(() => ({}));
    if (!quoteRes.ok) {
      setError((quoteJson as { error?: string }).error || 'Quotes could not be loaded');
      setQuotes([]);
      return;
    }
    if (!leadRes.ok) {
      setError((leadJson as { error?: string }).error || 'Leads could not be loaded for quote create');
    } else {
      setError('');
    }
    setQuotes((quoteJson as { quotes?: Quote[] }).quotes || []);
    setLeads(
      ((leadJson as { data?: Lead[] }).data || [])
        .filter((row) => row.id)
        .map((row) => ({
          ...row,
          email: row.work_email || row.email || null,
          name: row.full_name || row.name || null,
        }))
    );
  }, [debouncedQuery, statusFilter]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    const status = params.get('status');
    if (q) setQuery(q);
    if (status) setStatusFilter(status);
    const leadId = params.get('leadId');
    if (leadId) setForm((prev) => ({ ...prev, leadId }));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  usePlatformBus((events) => {
    if (events.some((event) => event.channel === 'sale.quote')) void load();
  });

  function checkoutHref(q: Quote) {
    const plan = encodeURIComponent(String(q.plan_id || ''));
    const billing = encodeURIComponent(String(q.billing_cycle || 'monthly'));
    return `/vaulthost/checkout?plan=${plan}&billing=${billing}&quote=${encodeURIComponent(q.id)}`;
  }

  function linePayload(rows: Line[]) {
    return rows
      .filter((row) => row.description.trim())
      .map((row) => ({
        description: row.description.trim(),
        quantity: Number(row.quantity || 1),
        unitPaise: Math.round(Number(row.unitInr || 0) * 100),
      }));
  }

  async function createQuote() {
    setBusy(true);
    const res = await adminFetch('create-sales-quote', {
      planId: form.planId,
      billingCycle: form.billingCycle,
      leadId: form.leadId || null,
      userId: form.userId || null,
      notes: form.notes || null,
      amountPaise: form.amountInr ? Math.round(Number(form.amountInr) * 100) : undefined,
      discountInr: form.discountInr ? Number(form.discountInr) : 0,
      billingCountry: form.billingCountry || null,
      buyerGstin: form.buyerGstin || null,
      customerEmail: form.customerEmail || null,
      customerName: form.customerName || null,
      lines: linePayload(form.lines),
      send: form.send,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Create failed');
      return;
    }
    const checkout = (json as { checkoutHref?: string }).checkoutHref || '';
    const mailed = (json as { mailed?: boolean }).mailed;
    setMsg(
      `Quote ${form.send ? 'sent' : 'saved as draft'}${checkout ? ` — ${checkout}` : ''}${
        form.send ? (mailed ? ' · email sent' : ' · email not sent (SMTP unset or no customer email)') : ''
      }`
    );
    await load();
  }

  async function openQuote(q: Quote) {
    setBusy(true);
    const res = await adminFetch('get-sales-quote', { quoteId: q.id });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Quote could not be opened');
      return;
    }
    const bundle = json as { quote?: Quote; lines?: Array<Record<string, unknown>> };
    const quote = bundle.quote || q;
    setSelected(quote);
    setEdit({
      notes: String(quote.notes || ''),
      discountInr: quote.discount_paise ? String(Number(quote.discount_paise) / 100) : '',
      customerEmail: String(quote.customer_email || ''),
      customerName: String(quote.customer_name || ''),
      billingCountry: String(quote.billing_country || ''),
      buyerGstin: '',
    });
    setLines(
      (bundle.lines || []).length
        ? (bundle.lines || []).map((line) => ({
            description: String(line.description || ''),
            quantity: String(line.quantity || 1),
            unitInr: String(Number(line.unit_paise || line.unitPaise || 0) / 100),
          }))
        : [emptyLine()]
    );
  }

  async function saveEdit() {
    if (!selected) return;
    setBusy(true);
    const res = await adminFetch('edit-sales-quote', {
      quoteId: selected.id,
      notes: edit.notes,
      discountInr: edit.discountInr ? Number(edit.discountInr) : 0,
      customerEmail: edit.customerEmail,
      customerName: edit.customerName,
      billingCountry: edit.billingCountry,
      buyerGstin: edit.buyerGstin,
      lines: linePayload(lines),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Edit failed');
      return;
    }
    setMsg(`Saved quote ${selected.quote_number}`);
    await load();
  }

  async function sendQuote(id: string) {
    setBusy(true);
    const res = await adminFetch('send-sales-quote', { quoteId: id });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Send failed');
      return;
    }
    setMsg('Quote emailed and marked sent');
    await load();
  }

  async function downloadPdf(q: Quote) {
    const res = await adminFetch('download-sales-quote-pdf', { quoteId: q.id });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'PDF could not be generated');
      return;
    }
    const b64 = String((json as { pdfBase64?: string }).pdfBase64 || '');
    const filename = String((json as { filename?: string }).filename || `${q.quote_number}.pdf`);
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function setStatus(id: string, status: string) {
    setBusy(true);
    const res = await adminFetch('update-sales-quote', { quoteId: id, status });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Update failed');
      return;
    }
    setMsg(`Updated to ${status}`);
    await load();
  }

  function inr(paise?: number) {
    return `₹${Math.round(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
  }

  const deskQuotes = useAutoDesk(quotes, 'quotes', { source: quotes, skip: ['status'] });
  return (
    <div className="p-6 space-y-6 max-w-6xl admin-page-enter">
      <div>
        <h1 className="text-xl font-semibold">Sales quotes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Create, edit, version, email, and download a PDF. Tax follows the buyer country. Settlement stays INR.
          Converted is set from a paid checkout.
        </p>
      </div>

      {error ? (
        <p className="text-sm text-red-400">
          {error} <button type="button" className="underline" onClick={() => void load()}>Retry</button>
        </p>
      ) : null}
      {msg ? <p className="text-sm text-signal">{msg}</p> : null}

      <AdminListToolbar
        query={query}
        onQuery={setQuery}
        status={statusFilter}
        onStatus={setStatusFilter}
        statuses={[
          { value: 'all', label: 'All statuses' },
          { value: 'draft', label: 'draft' },
          { value: 'sent', label: 'sent' },
          { value: 'accepted', label: 'accepted' },
          { value: 'declined', label: 'declined' },
          { value: 'rejected', label: 'rejected' },
          { value: 'expired', label: 'expired' },
          { value: 'converted', label: 'converted' },
        ]}
        onClear={() => {
          setQuery('');
          setStatusFilter('all');
        }}
        resultCount={quotes.length}
      />

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Create quote</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span>Plan ID</span>
            <select className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.planId} onChange={(e) => setForm((f) => ({ ...f, planId: e.target.value }))}>
              {getActivePlans().map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.name} ({plan.id})</option>
              ))}
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>Billing</span>
            <select className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.billingCycle} onChange={(e) => setForm((f) => ({ ...f, billingCycle: e.target.value }))}>
              <option value="monthly">monthly</option>
              <option value="annual">annual</option>
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>Lead (optional)</span>
            <select className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.leadId} onChange={(e) => setForm((f) => ({ ...f, leadId: e.target.value }))}>
              <option value="">No lead</option>
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>{lead.name || lead.company || lead.email || lead.id}</option>
              ))}
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>Customer (optional)</span>
            <AdminUserPicker value={form.userId} onChange={(id) => setForm((f) => ({ ...f, userId: id }))} placeholder="Customer email or UUID" />
          </label>
          <label className="text-xs space-y-1"><span>Customer email</span><input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.customerEmail} onChange={(e) => setForm((f) => ({ ...f, customerEmail: e.target.value }))} /></label>
          <label className="text-xs space-y-1"><span>Customer name</span><input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.customerName} onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))} /></label>
          <label className="text-xs space-y-1"><span>Override amount ₹</span><input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.amountInr} onChange={(e) => setForm((f) => ({ ...f, amountInr: e.target.value }))} /></label>
          <label className="text-xs space-y-1"><span>Discount ₹</span><input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.discountInr} onChange={(e) => setForm((f) => ({ ...f, discountInr: e.target.value }))} /></label>
          <label className="text-xs space-y-1"><span>Billing country</span><input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.billingCountry} onChange={(e) => setForm((f) => ({ ...f, billingCountry: e.target.value }))} placeholder="IN" /></label>
          <label className="text-xs space-y-1"><span>Buyer GSTIN</span><input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.buyerGstin} onChange={(e) => setForm((f) => ({ ...f, buyerGstin: e.target.value }))} /></label>
          <label className="text-xs space-y-1 sm:col-span-2"><span>Notes</span><input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></label>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium">Line items</p>
          {form.lines.map((line, idx) => (
            <div key={idx} className="grid sm:grid-cols-3 gap-2">
              <input placeholder="Description" className="rounded border border-border bg-background px-3 py-2 text-sm" value={line.description} onChange={(e) => setForm((f) => ({ ...f, lines: f.lines.map((row, i) => i === idx ? { ...row, description: e.target.value } : row) }))} />
              <input placeholder="Qty" className="rounded border border-border bg-background px-3 py-2 text-sm" value={line.quantity} onChange={(e) => setForm((f) => ({ ...f, lines: f.lines.map((row, i) => i === idx ? { ...row, quantity: e.target.value } : row) }))} />
              <input placeholder="Unit ₹" className="rounded border border-border bg-background px-3 py-2 text-sm" value={line.unitInr} onChange={(e) => setForm((f) => ({ ...f, lines: f.lines.map((row, i) => i === idx ? { ...row, unitInr: e.target.value } : row) }))} />
            </div>
          ))}
          <button type="button" className="text-xs underline" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, emptyLine()] }))}>Add line</button>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={form.send} onChange={(e) => setForm((f) => ({ ...f, send: e.target.checked }))} />
          Mark sent and email the customer when SMTP is configured
        </label>
        <button type="button" disabled={busy} onClick={() => void createQuote()} className="rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50">
          {form.send ? 'Create and mark sent' : 'Save draft'}
        </button>
      </div>

      {selected ? (
        <div className="rounded-xl border border-border p-4 space-y-3 admin-drawer">
          <div className="flex justify-between gap-2">
            <h2 className="text-sm font-semibold">Edit {selected.quote_number} · v{selected.version || 1}</h2>
            <button type="button" className="text-xs underline" onClick={() => setSelected(null)}>Close</button>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input className="rounded border border-border bg-background px-3 py-2 text-sm" value={edit.customerEmail} onChange={(e) => setEdit({ ...edit, customerEmail: e.target.value })} placeholder="Customer email" />
            <input className="rounded border border-border bg-background px-3 py-2 text-sm" value={edit.customerName} onChange={(e) => setEdit({ ...edit, customerName: e.target.value })} placeholder="Customer name" />
            <input className="rounded border border-border bg-background px-3 py-2 text-sm" value={edit.discountInr} onChange={(e) => setEdit({ ...edit, discountInr: e.target.value })} placeholder="Discount ₹" />
            <input className="rounded border border-border bg-background px-3 py-2 text-sm" value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} placeholder="Notes" />
          </div>
          {lines.map((line, idx) => (
            <div key={idx} className="grid sm:grid-cols-3 gap-2">
              <input className="rounded border border-border bg-background px-3 py-2 text-sm" value={line.description} onChange={(e) => setLines(lines.map((row, i) => i === idx ? { ...row, description: e.target.value } : row))} />
              <input className="rounded border border-border bg-background px-3 py-2 text-sm" value={line.quantity} onChange={(e) => setLines(lines.map((row, i) => i === idx ? { ...row, quantity: e.target.value } : row))} />
              <input className="rounded border border-border bg-background px-3 py-2 text-sm" value={line.unitInr} onChange={(e) => setLines(lines.map((row, i) => i === idx ? { ...row, unitInr: e.target.value } : row))} />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className="rounded-md bg-primary text-primary-foreground px-3 py-2 text-sm" onClick={() => void saveEdit()}>Save edit</button>
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm" onClick={() => void sendQuote(selected.id)}>Send email</button>
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm" onClick={() => void downloadPdf(selected)}>Download PDF</button>
          </div>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-border">
        <AutoToolbar desk={deskQuotes} noSearch />
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Quote</th>
              <th className="p-3">Plan</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Tax</th>
              <th className="p-3">Total</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {deskQuotes.visible.map((q) => (
              <tr key={q.id} className="border-t border-border admin-row-enter">
                <td className="p-3 font-mono text-xs">{q.quote_number}</td>
                <td className="p-3">{q.plan_id}</td>
                <td className="p-3 text-xs">{q.customer_email || (q.user_id ? q.user_id.slice(0, 8) : '—')}</td>
                <td className="p-3">{inr(q.tax_paise)}</td>
                <td className="p-3">{inr(q.total_paise)}</td>
                <td className="p-3">{q.status}</td>
                <td className="p-3 space-x-2 whitespace-nowrap">
                  <button type="button" className="text-xs text-signal underline" onClick={() => void openQuote(q)}>Open</button>
                  <button type="button" className="text-xs text-signal underline" onClick={() => void downloadPdf(q)}>PDF</button>
                  <button type="button" className="text-xs text-signal underline" onClick={() => void sendQuote(q.id)}>Send</button>
                  <button type="button" className="text-xs text-signal underline" onClick={() => void setStatus(q.id, 'accepted')}>Accept</button>
                  <button type="button" className="text-xs text-signal underline" onClick={() => void setStatus(q.id, 'rejected')}>Reject</button>
                  {q.checkout_order_id ? <span className="text-[11px] text-muted-foreground">order {String(q.checkout_order_id).slice(0, 8)}</span> : null}
                </td>
              </tr>
            ))}
            {!quotes.length ? (
              <tr><td className="p-4 text-muted-foreground" colSpan={7}>{query || statusFilter !== 'all' ? 'No quotes match this filter.' : 'No quotes yet.'}</td></tr>
            ) : null}
          </tbody>
        </table>
        <DeskPager desk={deskQuotes} />
      </div>
    </div>
  );
}
