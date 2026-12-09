'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

type Reseller = {
  company_name: string;
  margin_percent: number;
  credit_limit_paise: number;
  balance_paise: number;
  status: string;
  jurisdiction?: string | null;
  gst_number?: string | null;
  tax_id?: string | null;
};

type Customer = { id: string; customer_user_id: string; created_at: string };
type Order = { id: string; user_id: string; plan_name: string; status: string; total: number; currency?: string };
type Payout = { id: string; amount_paise: number; status: string; note: string; created_at: string };

export default function ResellerConsolePage() {
  const [reseller, setReseller] = useState<Reseller | null | undefined>(undefined);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [blocked, setBlocked] = useState(false);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const res = await fetch('/api/reseller/console');
    const json = await res.json();
    setReseller(json.reseller ?? null);
    setCustomers(json.customers || []);
    setOrders(json.orders || []);
    setPayouts(json.payouts || []);
    setBlocked(Boolean(json.blocked));
  }

  useEffect(() => { load(); }, []);

  async function linkCustomer(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/reseller/console', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const json = await res.json().catch(() => ({}));
    setMsg(res.ok ? 'Customer linked' : json.error || 'Link failed');
    if (res.ok) {
      setEmail('');
      load();
    }
  }

  if (reseller === undefined) return <p className="text-sm text-muted-foreground">Loading reseller console…</p>;

  if (!reseller) {
    return (
      <div className="max-w-xl space-y-3">
        <h1 className="text-2xl font-semibold">Reseller console</h1>
        <p className="text-sm text-muted-foreground">
          This login is not an authorized reseller. Apply as a reseller, then a master admin must authorize the account.
        </p>
        <Link href="/portal/partners" className="text-sm text-signal">Open partner programs</Link>
      </div>
    );
  }

  const inr = (paise: number) => `₹${(Number(paise || 0) / 100).toLocaleString('en-IN')}`;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{reseller.company_name}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Status {reseller.status} · margin {reseller.margin_percent}% · credit {inr(reseller.credit_limit_paise)} · balance {inr(reseller.balance_paise)}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          Tax {reseller.jurisdiction || 'IN'} · {reseller.gst_number || reseller.tax_id || 'missing'}
        </p>
      </div>
      {blocked && (
        <p className="text-sm text-amber-400">This reseller account is not active. Customer linking is closed until staff set it active.</p>
      )}
      <form onSubmit={linkCustomer} className="flex flex-wrap gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Existing customer email"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
          disabled={blocked}
        />
        <button type="submit" disabled={blocked} className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">
          Link customer
        </button>
      </form>
      {msg && <p className="text-sm">{msg}</p>}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Customers ({customers.length})</h2>
        {customers.map((c) => (
          <p key={c.id} className="text-xs font-mono">{c.customer_user_id}</p>
        ))}
        {customers.length === 0 && <p className="text-sm text-muted-foreground">No linked customers yet.</p>}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Their orders</h2>
        {orders.map((o) => (
          <p key={o.id} className="text-sm">
            {o.plan_name} · {o.status} · {o.currency || 'INR'} {Number(o.total || 0).toLocaleString('en-IN')}
          </p>
        ))}
        {orders.length === 0 && <p className="text-sm text-muted-foreground">No orders for linked customers.</p>}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Recorded payouts</h2>
        <p className="text-xs text-muted-foreground">Staff record these. A row is not a bank transfer.</p>
        {payouts.map((payout) => (
          <p key={payout.id} className="text-sm">
            {inr(payout.amount_paise)} · {payout.note}
          </p>
        ))}
        {payouts.length === 0 && <p className="text-sm text-muted-foreground">None recorded.</p>}
      </section>
    </div>
  );
}
