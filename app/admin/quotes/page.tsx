'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { AdminUserPicker } from '../components/AdminUserPicker';
import { getActivePlans } from '@/lib/platform/plan-registry';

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
  billing_country?: string | null;
  tax_profile?: string | null;
  valid_until?: string | null;
  notes?: string | null;
};

export default function AdminQuotesPage() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    planId: 'vps-standard',
    billingCycle: 'monthly',
    leadId: '',
    userId: '',
    notes: '',
    amountInr: '',
    billingCountry: '',
    buyerGstin: '',
    send: true,
  });

  async function load() {
    const res = await adminFetch('list-sales-quotes', { limit: 50 });
    const json = await res.json().catch(() => ({}));
    setQuotes((json as { quotes?: Quote[] }).quotes || []);
  }

  useEffect(() => {
    void load();
  }, []);

  const visible = quotes.filter((q) => {
    if (statusFilter !== 'all' && q.status !== statusFilter) return false;
    const hay = `${q.quote_number} ${q.plan_id || ''} ${q.status} ${q.lead_id || ''} ${q.user_id || ''} ${q.notes || ''}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  async function createQuote() {
    setBusy(true);
    const res = await adminFetch('create-sales-quote', {
      planId: form.planId,
      billingCycle: form.billingCycle,
      leadId: form.leadId || null,
      userId: form.userId || null,
      notes: form.notes || null,
      amountPaise: form.amountInr ? Math.round(Number(form.amountInr) * 100) : undefined,
      billingCountry: form.billingCountry || null,
      buyerGstin: form.buyerGstin || null,
      send: form.send,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Create failed');
      return;
    }
    const checkout = (json as { checkoutHref?: string }).checkoutHref || '';
    setMsg(`Quote created${checkout ? ` — ${checkout}` : ''}`);
    await load();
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

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-semibold">Sales quotes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Lead → quote → checkout. Tax follows the buyer country / tax profile. Missing country
          uses the documented checkout default IN. Non-India buyers are quoted export 0% GST.
          Settlement stays INR. Customer pays via the checkout link (registry plan IDs only).
        </p>
      </div>

      {msg ? <p className="text-sm text-signal">{msg}</p> : null}

      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search quote number, plan, lead, or notes"
          className="flex-1 min-w-[220px] rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="sent">sent</option>
          <option value="accepted">accepted</option>
          <option value="declined">declined</option>
          <option value="converted">converted</option>
        </select>
      </div>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Create quote</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span>Plan ID</span>
            <select
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={form.planId}
              onChange={(e) => setForm((f) => ({ ...f, planId: e.target.value }))}
            >
              {getActivePlans().map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} ({plan.id})
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>Billing</span>
            <select
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={form.billingCycle}
              onChange={(e) => setForm((f) => ({ ...f, billingCycle: e.target.value }))}
            >
              <option value="monthly">monthly</option>
              <option value="annual">annual</option>
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>Lead ID (optional)</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={form.leadId}
              onChange={(e) => setForm((f) => ({ ...f, leadId: e.target.value }))}
            />
          </label>
          <label className="text-xs space-y-1">
            <span>Customer (optional)</span>
            <AdminUserPicker
              value={form.userId}
              onChange={(id) => setForm((f) => ({ ...f, userId: id }))}
              placeholder="Customer email or UUID"
            />
          </label>
          <label className="text-xs space-y-1">
            <span>Override amount ₹ (optional)</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={form.amountInr}
              onChange={(e) => setForm((f) => ({ ...f, amountInr: e.target.value }))}
            />
          </label>
          <label className="text-xs space-y-1">
            <span>Billing country (ISO-2, optional)</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={form.billingCountry}
              onChange={(e) => setForm((f) => ({ ...f, billingCountry: e.target.value }))}
              placeholder="IN"
            />
          </label>
          <label className="text-xs space-y-1">
            <span>Buyer GSTIN (India B2B, optional)</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={form.buyerGstin}
              onChange={(e) => setForm((f) => ({ ...f, buyerGstin: e.target.value }))}
            />
          </label>
          <label className="text-xs space-y-1 sm:col-span-2">
            <span>Notes</span>
            <input
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void createQuote()}
          className="rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          Create &amp; mark sent
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Quote</th>
              <th className="p-3">Plan</th>
              <th className="p-3">Tax</th>
              <th className="p-3">Total</th>
              <th className="p-3">Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((q) => (
              <tr key={q.id} className="border-t border-border">
                <td className="p-3 font-mono text-xs">{q.quote_number}</td>
                <td className="p-3">{q.plan_id}</td>
                <td className="p-3">
                  {inr(q.tax_paise)}
                  {q.tax_profile ? ` · ${q.tax_profile}` : ''}
                  {q.billing_country ? ` · ${q.billing_country}` : ''}
                </td>
                <td className="p-3">{inr(q.total_paise)}</td>
                <td className="p-3">{q.status}</td>
                <td className="p-3 space-x-2">
                  <button
                    type="button"
                    className="text-xs text-signal underline"
                    onClick={() => void setStatus(q.id, 'accepted')}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="text-xs text-signal underline"
                    onClick={() => void setStatus(q.id, 'declined')}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    className="text-xs text-signal underline"
                    onClick={() => void setStatus(q.id, 'converted')}
                  >
                    Converted
                  </button>
                </td>
              </tr>
            ))}
            {!visible.length ? (
              <tr>
                <td className="p-4 text-muted-foreground" colSpan={6}>
                  {quotes.length ? 'No quotes match this filter.' : 'No quotes yet.'}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
