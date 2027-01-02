'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { adminFetch } from '../components/admin-fetch';
import { useAdmin } from '../layout-client';
import { canStaffAuthorize } from '@/lib/modules/partner-apply/states';
import { partnerTaxIdentityLabel } from '@/lib/modules/partner-apply/tax-labels';
import type { PartnerApplicationRecord } from '@/lib/modules/partner-apply/types';
import type { PartnerOpsItem } from '@/lib/partners/ops';
import type { PartnerProgramProfile } from '@/lib/partners/profile';

type ResellerRow = {
  id: string;
  company_name?: string;
  contact_email?: string;
  status?: string;
  gst_number?: string | null;
  tax_id?: string | null;
  jurisdiction?: string | null;
  commission_payable_paise?: number;
  margin_percent?: number;
  credit_limit_paise?: number;
  credit_used_paise?: number;
  settlement_mode?: string;
  storefront_slug?: string | null;
  brand_tagline?: string | null;
  brand_support_email?: string | null;
};

type ResellerDetail = {
  reseller: ResellerRow & {
    user_id?: string;
    brand_logo_url?: string | null;
    brand_primary_color?: string | null;
    brand_website_url?: string | null;
  };
  customers: Array<{ id: string; customer_user_id: string; email?: string | null; created_at: string }>;
  orders: Array<{ id: string; plan_name?: string | null; status?: string; total?: number; created_at: string }>;
  payouts: Array<{ id: string; gross_paise?: number; net_paid_paise?: number; bank_utr?: string | null; created_at: string }>;
  services?: Array<{ id: string; plan_name?: string | null; status?: string; hostname?: string | null; location?: string | null }>;
  invites?: Array<{ id: string; email: string; expires_at: string; accepted_user_id?: string | null }>;
  ledger?: Array<{ id: string; account_type?: string; entry_type?: string; amount_paise?: number; created_at: string }>;
  keys?: Array<{ id: string; name?: string; key_prefix?: string; is_active?: boolean }>;
  license?: { allowed?: boolean; status?: string; reason?: string; expires_at?: string | null; tier?: string } | null;
  storefront?: { slug?: string | null; href?: string | null };
};

function inr(paise: number | undefined) {
  return `₹${((Number(paise) || 0) / 100).toLocaleString('en-IN')}`;
}

export default function AdminPartnersPage() {
  const adminCtx = useAdmin();
  const canWrite = Boolean(
    adminCtx?.admin?.permissions?.includes('admin.invoices.write') || adminCtx?.admin?.role === 'master',
  );
  const [rows, setRows] = useState<PartnerApplicationRecord[]>([]);
  const [resellers, setResellers] = useState<ResellerRow[]>([]);
  const [ops, setOps] = useState<PartnerOpsItem[]>([]);
  const [profiles, setProfiles] = useState<PartnerProgramProfile[]>([]);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [programFilter, setProgramFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [detail, setDetail] = useState<ResellerDetail | null>(null);
  const [authorize, setAuthorize] = useState({ id: '', margin: '20', creditInr: '10000' });
  const [edit, setEdit] = useState({ id: '', margin: '', creditInr: '', status: 'active', settlement: 'commission_payout' });
  const [payout, setPayout] = useState({
    resellerId: '',
    grossInr: '',
    tdsInr: '0',
    gstInr: '0',
    invoiceNo: '',
    bankUtr: '',
    note: '',
  });
  const [repayment, setRepayment] = useState({
    resellerId: '',
    amountInr: '',
    bankUtr: '',
    note: '',
  });
  const [opsNote, setOpsNote] = useState('');
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoadError('');
    const [appsRes, resRes, opsRes] = await Promise.all([
      adminFetch('list-partner-applications'),
      adminFetch('list-resellers'),
      adminFetch('list-partner-ops'),
    ]);
    const appsJson = await appsRes.json().catch(() => ({}));
    const resJson = await resRes.json().catch(() => ({}));
    const opsJson = await opsRes.json().catch(() => ({}));
    const errors = [
      !appsRes.ok ? ((appsJson as { error?: string }).error || 'Partner applications could not be loaded') : '',
      !resRes.ok ? ((resJson as { error?: string }).error || 'Reseller accounts could not be loaded') : '',
      !opsRes.ok ? ((opsJson as { error?: string }).error || 'Partner operations could not be loaded') : '',
    ].filter(Boolean);
    if (errors.length) setLoadError(errors.join(' · '));
    if (appsRes.ok) setRows((appsJson as { applications?: PartnerApplicationRecord[] }).applications || []);
    if (resRes.ok) setResellers((resJson as { resellers?: ResellerRow[] }).resellers || []);
    if (opsRes.ok) {
      setOps((opsJson as { items?: PartnerOpsItem[] }).items || []);
      setProfiles((opsJson as { profiles?: PartnerProgramProfile[] }).profiles || []);
    }
  }

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) setQuery(q);
    void load();
  }, []);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== 'all' && String(row.status) !== statusFilter) return false;
      if (programFilter !== 'all' && String(row.program) !== programFilter) return false;
      const hay = `${row.company_name} ${row.contact_email} ${row.program} ${row.tax_id} ${row.status}`.toLowerCase();
      return !q || hay.includes(q);
    });
  }, [query, rows, statusFilter, programFilter]);

  const filteredResellers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resellers.filter((row) => {
      if (accountFilter !== 'all' && String(row.status || '') !== accountFilter) return false;
      const hay = `${row.company_name || ''} ${row.contact_email || ''} ${row.status || ''} ${row.id} ${row.storefront_slug || ''}`.toLowerCase();
      return !q || hay.includes(q);
    });
  }, [query, resellers, accountFilter]);

  const pending = filteredApps.filter((r) => r.status === 'pending' || r.status === 'review');
  const approved = filteredApps.filter((r) => r.status === 'approved');
  const decided = filteredApps.filter((r) => r.status === 'authorized' || r.status === 'rejected');
  const openOps = ops.filter((item) => item.status !== 'closed');
  const visibleOps = ops.filter((item) => {
    if (programFilter !== 'all' && String(item.program) !== programFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const hay = `${item.id} ${item.title} ${item.program} ${item.status} ${item.body || ''}`.toLowerCase();
    return hay.includes(q);
  });
  const visibleProfiles = profiles.filter((row) => {
    if (programFilter !== 'all' && String(row.program) !== programFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const hay = `${row.user_id} ${row.program} ${row.regions || ''} ${row.capacity_summary || ''} ${row.delivery_scope || ''} ${row.named_leads || ''}`.toLowerCase();
    return hay.includes(q);
  });

  async function review(id: string, status: 'approved' | 'rejected' | 'review') {
    if (status === 'rejected' && !window.confirm('Reject this partner application?')) return;
    setBusy(`${status}-${id}`);
    const res = await adminFetch('review-partner-application', { id, status, review_note: note });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Update failed');
      return;
    }
    const program = rows.find((row) => row.id === id)?.program;
    setMsg(
      program === 'reseller'
        ? `Marked ${status}. Reseller authorization remains a separate action.`
        : `Marked ${status}. Approval opens the ${program || 'partner'} desk. It does not attach nodes or start unsupervised delivery.`
    );
    await load();
  }

  async function authorizeReseller(row: PartnerApplicationRecord) {
    setBusy(`auth-${row.id}`);
    const res = await adminFetch('authorize-partner-application', {
      id: row.id,
      margin_percent: Number(authorize.id === row.id ? authorize.margin : 20),
      credit_limit_inr: Number(authorize.id === row.id ? authorize.creditInr : 10000),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Authorize failed — contact must already be a portal user');
      return;
    }
    setMsg(`Reseller authorized for ${row.contact_email}.`);
    setAuthorize({ id: '', margin: '20', creditInr: '10000' });
    await load();
  }

  async function openDetail(id: string) {
    setBusy(`detail-${id}`);
    const res = await adminFetch('get-reseller-detail', { id });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Unable to load reseller');
      return;
    }
    setDetail(json as ResellerDetail);
  }

  async function saveReseller() {
    if (!edit.id) return;
    setBusy('save-reseller');
    const res = await adminFetch('update-reseller', {
      id: edit.id,
      margin_percent: Number(edit.margin),
      credit_limit_inr: Number(edit.creditInr),
      status: edit.status,
      settlement_mode: edit.settlement,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Reseller update failed');
      return;
    }
    setMsg('Reseller commercial settings saved.');
    await load();
    await openDetail(edit.id);
  }

  async function updateOps(id: string, status: string) {
    setBusy(`ops-${id}`);
    const res = await adminFetch('update-partner-ops', { id, status, staff_note: opsNote });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Work-item update failed');
      return;
    }
    setMsg(`Work item marked ${status}.`);
    await load();
  }

  const deskResellers = useAutoDesk(filteredResellers, 'resellers', { source: resellers });
  const deskPartnerProfiles = useAutoDesk(visibleProfiles, 'partner-profiles', { source: profiles, local: true });
  const deskPartnerOps = useAutoDesk(visibleOps, 'partner-ops', { source: ops, local: true });
  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-xl font-semibold">Partners & resellers</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review applications, authorize reseller offices, change commercial settings, record GST/TDS
          payouts, and work infrastructure and delivery queues. Approval does not attach nodes or
          start unsupervised delivery. Automatic bank transfer is not shipped.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-5">
        <article className="rounded border border-border p-3">
          <p className="text-xs text-muted-foreground">Pending applications</p>
          <p className="text-xl font-semibold">{rows.filter((r) => r.status === 'pending' || r.status === 'review').length}</p>
        </article>
        <article className="rounded border border-border p-3">
          <p className="text-xs text-muted-foreground">Active resellers</p>
          <p className="text-xl font-semibold">{resellers.filter((r) => r.status === 'active').length}</p>
        </article>
        <article className="rounded border border-border p-3">
          <p className="text-xs text-muted-foreground">Suspended</p>
          <p className="text-xl font-semibold">{resellers.filter((r) => r.status === 'suspended').length}</p>
        </article>
        <article className="rounded border border-border p-3">
          <p className="text-xs text-muted-foreground">Open work items</p>
          <p className="text-xl font-semibold">{openOps.length}</p>
        </article>
        <article className="rounded border border-border p-3">
          <p className="text-xs text-muted-foreground">Infra / delivery approved</p>
          <p className="text-xl font-semibold">
            {rows.filter((r) => (r.program === 'infra' || r.program === 'delivery') && (r.status === 'approved' || r.status === 'authorized')).length}
          </p>
        </article>
      </section>

      <div className="flex flex-wrap gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search company, email, tax id, or reseller id"
          className="flex-1 min-w-[220px] rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="all">All application states</option>
          <option value="pending">Pending</option>
          <option value="review">Review</option>
          <option value="approved">Approved</option>
          <option value="authorized">Authorized</option>
          <option value="rejected">Rejected</option>
        </select>
        <select
          value={programFilter}
          onChange={(e) => setProgramFilter(e.target.value)}
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="all">All programs</option>
          <option value="reseller">Reseller</option>
          <option value="infra">Infrastructure</option>
          <option value="delivery">Delivery</option>
        </select>
        <select
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="all">All reseller accounts</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="pending">Pending</option>
        </select>
      </div>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Review note (optional, applied to the next review decision)"
        className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
        rows={2}
      />

      {loadError ? (
        <div className="rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {loadError}{' '}
          <button type="button" className="underline" onClick={() => void load()}>Retry</button>
        </div>
      ) : null}
      {msg && <p className="text-sm">{msg}</p>}

      <section className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Reseller accounts ({filteredResellers.length})</h2>
        {filteredResellers.length === 0 ? (
          <p className="text-sm text-muted-foreground">None match. Approve a reseller application, then authorize.</p>
        ) : (
          <div className="overflow-x-auto">
            <AutoToolbar desk={deskResellers} noSearch />
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">Company</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Margin</th>
                  <th className="py-2 pr-3">Payable</th>
                  <th className="py-2 pr-3">Credit</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {deskResellers.visible.map((r) => (
                  <tr key={r.id} className="border-t border-border/50">
                    <td className="py-2 pr-3">
                      <div className="font-medium">{r.company_name || '—'}</div>
                      <div className="text-xs text-muted-foreground">{r.contact_email}</div>
                    </td>
                    <td className="py-2 pr-3 uppercase text-xs">{r.status}</td>
                    <td className="py-2 pr-3">{r.margin_percent ?? '—'}%</td>
                    <td className="py-2 pr-3">{inr(r.commission_payable_paise)}</td>
                    <td className="py-2 pr-3">
                      {inr(r.credit_used_paise)} / {inr(r.credit_limit_paise)}
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        className="text-xs text-signal underline"
                        onClick={() => {
                          setEdit({
                            id: r.id,
                            margin: String(r.margin_percent ?? 0),
                            creditInr: String(((Number(r.credit_limit_paise) || 0) / 100).toFixed(2)),
                            status: String(r.status || 'active'),
                            settlement: String(r.settlement_mode || 'commission_payout'),
                          });
                          setPayout((prev) => ({ ...prev, resellerId: r.id }));
                          void openDetail(r.id);
                        }}
                      >
                        Open 360
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DeskPager desk={deskResellers} />
          </div>
        )}
      </section>

      {detail && (
        <section className="rounded border border-border p-4 space-y-4">
          <div className="flex flex-wrap justify-between gap-2">
            <h2 className="text-sm font-semibold">
              {detail.reseller.company_name || 'Reseller'} · {detail.reseller.contact_email}
            </h2>
            <button type="button" className="text-xs underline" onClick={() => setDetail(null)}>
              Close
            </button>
          </div>
          <form
            className="grid gap-2 sm:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              void saveReseller();
            }}
          >
            <label className="text-xs space-y-1">
              Margin %
              <input
                value={edit.margin}
                onChange={(e) => setEdit({ ...edit, margin: e.target.value })}
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              />
            </label>
            <label className="text-xs space-y-1">
              Credit limit (₹)
              <input
                value={edit.creditInr}
                onChange={(e) => setEdit({ ...edit, creditInr: e.target.value })}
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              />
            </label>
            <label className="text-xs space-y-1">
              Status
              <select
                value={edit.status}
                onChange={(e) => setEdit({ ...edit, status: e.target.value })}
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              >
                <option value="active">active</option>
                <option value="suspended">suspended</option>
                <option value="pending">pending</option>
              </select>
            </label>
            <label className="text-xs space-y-1">
              Settlement
              <select
                value={edit.settlement}
                onChange={(e) => setEdit({ ...edit, settlement: e.target.value })}
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              >
                <option value="commission_payout">commission_payout</option>
                <option value="wholesale_invoice">wholesale_invoice</option>
              </select>
            </label>
            <button type="submit" className="sm:col-span-4 w-fit rounded bg-signal px-3 py-1.5 text-xs font-semibold text-black">
              Save commercial settings
            </button>
          </form>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <p>
              Settlement {detail.reseller.settlement_mode || 'commission_payout'} · margin {detail.reseller.margin_percent ?? '—'}%
            </p>
            <p>
              Credit {inr(detail.reseller.credit_used_paise)} used / {inr(detail.reseller.credit_limit_paise)} limit
            </p>
            <p>
              License {detail.license ? `${detail.license.status}${detail.license.allowed ? '' : ' · blocked'}` : 'not loaded'}
              {detail.license?.tier ? ` · ${detail.license.tier}` : ''}
            </p>
            <p>
              {detail.storefront?.href ? (
                <Link href={detail.storefront.href} className="text-signal underline">
                  Open storefront {detail.storefront.href}
                </Link>
              ) : (
                'Storefront slug not assigned'
              )}
            </p>
            <p className="sm:col-span-2">
              Brand {detail.reseller.brand_tagline || 'no tagline'}
              {detail.reseller.brand_support_email ? ` · ${detail.reseller.brand_support_email}` : ''}
            </p>
            <p>
              Tax {detail.reseller.gst_number || detail.reseller.tax_id || 'missing'} · {detail.reseller.jurisdiction || 'IN'}
            </p>
            <p>Payable {inr(detail.reseller.commission_payable_paise)}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3 text-sm">
            <div>
              <h3 className="text-xs font-semibold mb-2">Customers ({detail.customers.length})</h3>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {detail.customers.map((c) => (
                  <li key={c.id}>{c.email || c.customer_user_id.slice(0, 8)}</li>
                ))}
                {!detail.customers.length && <li>None linked.</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold mb-2">Recent orders ({detail.orders.length})</h3>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {detail.orders.map((o) => (
                  <li key={o.id}>
                    {o.plan_name || 'Plan'} · {o.status} · ₹{Number(o.total || 0).toLocaleString('en-IN')}
                  </li>
                ))}
                {!detail.orders.length && <li>No attributed orders.</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold mb-2">Payouts ({detail.payouts.length})</h3>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {detail.payouts.map((p) => (
                  <li key={p.id}>
                    {inr(p.net_paid_paise ?? p.gross_paise)} · {p.bank_utr || 'UTR pending'}
                  </li>
                ))}
                {!detail.payouts.length && <li>No payouts recorded.</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold mb-2">Services ({(detail.services || []).length})</h3>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {(detail.services || []).map((s) => (
                  <li key={s.id}>
                    {s.plan_name || 'Service'} · {s.status} · {s.hostname || s.location || 'no hostname'}
                  </li>
                ))}
                {!(detail.services || []).length && <li>No attributed services.</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold mb-2">Invites ({(detail.invites || []).length})</h3>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {(detail.invites || []).map((i) => (
                  <li key={i.id}>
                    {i.email} · {i.accepted_user_id ? 'accepted' : 'open'} · expires{' '}
                    {new Date(i.expires_at).toLocaleDateString('en-IN')}
                  </li>
                ))}
                {!(detail.invites || []).length && <li>No invites.</li>}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold mb-2">Ledger / keys</h3>
              <ul className="space-y-1 text-xs text-muted-foreground">
                {(detail.ledger || []).slice(0, 8).map((e) => (
                  <li key={e.id}>
                    {e.account_type}/{e.entry_type} · {inr(e.amount_paise)}
                  </li>
                ))}
                {(detail.keys || []).map((k) => (
                  <li key={k.id}>
                    Key {k.name || k.key_prefix} · {k.is_active ? 'active' : 'revoked'}
                  </li>
                ))}
                {!(detail.ledger || []).length && !(detail.keys || []).length && <li>No ledger rows or keys.</li>}
              </ul>
            </div>
          </div>
        </section>
      )}

      <ApplicationList
        title="Needs review"
        rows={pending}
        busy={busy}
        onReview={review}
        onAuthorize={authorizeReseller}
        showAuthorize={false}
        authorize={authorize}
        setAuthorize={setAuthorize}
      />
      <ApplicationList
        title="Approved — authorize reseller separately"
        rows={approved}
        busy={busy}
        onReview={review}
        onAuthorize={authorizeReseller}
        showAuthorize
        authorize={authorize}
        setAuthorize={setAuthorize}
      />
      <ApplicationList
        title="Authorized or rejected"
        rows={decided}
        busy={busy}
        onReview={review}
        onAuthorize={authorizeReseller}
        showAuthorize={false}
        authorize={authorize}
        setAuthorize={setAuthorize}
      />

      <section className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Partner program profiles</h2>
        {visibleProfiles.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved capacity or delivery profiles yet.</p>
        ) : (
          <>
          <AutoToolbar desk={deskPartnerProfiles} noSearch />
          <ul className="space-y-2">
            {deskPartnerProfiles.visible.map((row) => (
              <li key={`${row.user_id}-${row.program}`} className="border-b border-border/40 pb-3 last:border-0 space-y-1">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <strong>{row.program}</strong>
                  <span className="font-mono text-xs">{row.user_id}</span>
                </div>
                {row.regions && <p className="text-sm">{row.regions}</p>}
                {row.capacity_summary && <p className="text-sm text-muted-foreground">{row.capacity_summary}</p>}
                {row.facilities_note && <p className="text-sm text-muted-foreground">{row.facilities_note}</p>}
                {row.noc_contact && <p className="text-xs text-muted-foreground">NOC: {row.noc_contact}</p>}
                {row.named_leads && <p className="text-xs text-muted-foreground">Leads: {row.named_leads}</p>}
                {row.security_contact && <p className="text-xs text-muted-foreground">Security: {row.security_contact}</p>}
                {row.delivery_scope && <p className="text-sm text-muted-foreground">{row.delivery_scope}</p>}
                {row.escalation_email && <p className="text-xs text-muted-foreground">Escalation: {row.escalation_email}</p>}
              </li>
            ))}
          </ul>
          <DeskPager desk={deskPartnerProfiles} />
          </>
        )}
      </section>

      <section className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Infrastructure and delivery queue</h2>
        <textarea
          value={opsNote}
          onChange={(e) => setOpsNote(e.target.value)}
          placeholder="Staff note applied to the next work-item update"
          className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
          rows={2}
        />
        {ops.length === 0 ? (
          <p className="text-sm text-muted-foreground">No partner work items yet.</p>
        ) : visibleOps.length === 0 ? (
          <p className="text-sm text-muted-foreground">No partner work items match this search.</p>
        ) : (
          <>
          <AutoToolbar desk={deskPartnerOps} noSearch />
          <ul className="space-y-2">
            {deskPartnerOps.visible.map((item) => (
              <li key={item.id} className="border-b border-border/40 pb-3 last:border-0 space-y-1">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <strong>{item.title}</strong>
                  <span className="font-mono text-xs uppercase">{item.status}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.program} · {String(item.kind).replace('_', ' ')}
                  {item.region ? ` · ${item.region}` : ''}
                </p>
                <p className="text-sm">{item.body}</p>
                {item.staff_note && <p className="text-xs text-muted-foreground">Note: {item.staff_note}</p>}
                <div className="flex flex-wrap gap-2">
                  {(['in_progress', 'waiting', 'closed'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      disabled={busy != null}
                      className="text-xs rounded border border-border px-2 py-1"
                      onClick={() => void updateOps(item.id, status)}
                    >
                      {status.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <DeskPager desk={deskPartnerOps} />
          </>
        )}
      </section>

      <form
        className="grid gap-2 sm:grid-cols-3 rounded border border-border p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!canWrite) {
            setMsg('Your role cannot record reseller payouts.');
            return;
          }
          if (!window.confirm('Record this reseller payout? No bank transfer is sent from this desk.')) return;
          if (!/^[0-9a-f-]{36}$/i.test(payout.resellerId)) {
            setMsg('Pick a reseller from the list — payouts use the reseller UUID.');
            return;
          }
          const res = await adminFetch('record-reseller-payout', {
            resellerId: payout.resellerId,
            grossPaise: Math.round(Number(payout.grossInr) * 100),
            tdsPaise: Math.round(Number(payout.tdsInr || 0) * 100),
            gstPaise: Math.round(Number(payout.gstInr || 0) * 100),
            resellerInvoiceNo: payout.invoiceNo,
            bankUtr: payout.bankUtr,
            note: payout.note,
          });
          const json = await res.json().catch(() => ({}));
          setMsg((json as { message?: string; error?: string }).message || (json as { error?: string }).error || 'Payout was not recorded');
          if (res.ok) {
            setPayout({ resellerId: '', grossInr: '', tdsInr: '0', gstInr: '0', invoiceNo: '', bankUtr: '', note: '' });
            await load();
            if (detail) await openDetail(detail.reseller.id);
          }
        }}
      >
        <h2 className="sm:col-span-3 text-sm font-semibold">Record a reseller payout</h2>
        <p className="sm:col-span-3 text-xs text-muted-foreground">
          Staff-recorded GST/TDS settlement. No bank transfer is sent from this desk.
        </p>
        <select
          required
          value={payout.resellerId}
          onChange={(e) => setPayout({ ...payout, resellerId: e.target.value })}
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="">Select reseller…</option>
          {resellers.map((r) => (
            <option key={r.id} value={r.id}>
              {(r.company_name || r.contact_email || r.id).slice(0, 48)}
            </option>
          ))}
        </select>
        <input
          required
          value={payout.grossInr}
          onChange={(e) => setPayout({ ...payout, grossInr: e.target.value })}
          placeholder="Gross ₹"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          value={payout.tdsInr}
          onChange={(e) => setPayout({ ...payout, tdsInr: e.target.value })}
          placeholder="TDS ₹"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          value={payout.gstInr}
          onChange={(e) => setPayout({ ...payout, gstInr: e.target.value })}
          placeholder="GST ₹"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          value={payout.invoiceNo}
          onChange={(e) => setPayout({ ...payout, invoiceNo: e.target.value })}
          placeholder="Reseller invoice no"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          value={payout.bankUtr}
          onChange={(e) => setPayout({ ...payout, bankUtr: e.target.value })}
          placeholder="Bank UTR (optional until transfer)"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          required
          minLength={8}
          value={payout.note}
          onChange={(e) => setPayout({ ...payout, note: e.target.value })}
          placeholder="What was paid, and how"
          className="sm:col-span-3 rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="sm:col-span-3 w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          Record payout
        </button>
      </form>

      <form
        className="grid gap-2 sm:grid-cols-3 rounded border border-border p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!/^[0-9a-f-]{36}$/i.test(repayment.resellerId)) {
            setMsg('Pick a reseller from the list — repayments use the reseller UUID.');
            return;
          }
          const res = await adminFetch('record-reseller-repayment', {
            resellerId: repayment.resellerId,
            amountPaise: Math.round(Number(repayment.amountInr) * 100),
            bankUtr: repayment.bankUtr,
            note: repayment.note,
          });
          const json = await res.json().catch(() => ({}));
          setMsg((json as { message?: string; error?: string }).message || (json as { error?: string }).error || 'Repayment was not recorded');
          if (res.ok) {
            setRepayment({ resellerId: '', amountInr: '', bankUtr: '', note: '' });
            await load();
            if (detail) await openDetail(detail.reseller.id);
          }
        }}
      >
        <h2 className="sm:col-span-3 text-sm font-semibold">Record a wholesale repayment</h2>
        <p className="sm:col-span-3 text-xs text-muted-foreground">
          Staff-recorded INR repayment against wholesale credit used. No bank transfer is sent from this desk.
        </p>
        <select
          required
          value={repayment.resellerId}
          onChange={(e) => setRepayment({ ...repayment, resellerId: e.target.value })}
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="">Select reseller…</option>
          {resellers.map((r) => (
            <option key={r.id} value={r.id}>
              {(r.company_name || r.contact_email || r.id).slice(0, 48)}
            </option>
          ))}
        </select>
        <input
          required
          value={repayment.amountInr}
          onChange={(e) => setRepayment({ ...repayment, amountInr: e.target.value })}
          placeholder="Amount ₹"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          value={repayment.bankUtr}
          onChange={(e) => setRepayment({ ...repayment, bankUtr: e.target.value })}
          placeholder="Bank UTR (optional until transfer)"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          required
          minLength={8}
          value={repayment.note}
          onChange={(e) => setRepayment({ ...repayment, note: e.target.value })}
          placeholder="What was received, and how"
          className="sm:col-span-3 rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="sm:col-span-3 w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          Record repayment
        </button>
      </form>
    </div>
  );
}

function ApplicationList({
  title,
  rows,
  busy,
  onReview,
  onAuthorize,
  showAuthorize,
  authorize,
  setAuthorize,
}: {
  title: string;
  rows: PartnerApplicationRecord[];
  busy: string | null;
  onReview: (id: string, status: 'approved' | 'rejected' | 'review') => void;
  onAuthorize: (row: PartnerApplicationRecord) => void;
  showAuthorize: boolean;
  authorize: { id: string; margin: string; creditInr: string };
  setAuthorize: (value: { id: string; margin: string; creditInr: string }) => void;
}) {
  const deskPartnerApps = useAutoDesk(rows, 'partner-apps', { source: rows, local: true });
  if (rows.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      <AutoToolbar desk={deskPartnerApps} noSearch />
      {deskPartnerApps.visible.map((row) => (
        <article key={row.id} className="rounded border border-border p-4 space-y-2">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{row.company_name}</strong>
            <span className="text-xs font-mono uppercase">{row.status}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {row.program} · {row.jurisdiction} · {partnerTaxIdentityLabel(row.jurisdiction)} {row.tax_id} ·{' '}
            {row.contact_email}
          </p>
          {row.regions && <p className="text-sm">{row.regions}</p>}
          {row.capacity_summary && <p className="text-sm text-muted-foreground">{row.capacity_summary}</p>}
          {row.message && <p className="text-sm text-muted-foreground">{row.message}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy != null}
              className="text-xs rounded bg-green-600/20 px-2 py-1 disabled:opacity-50"
              onClick={() => onReview(row.id, 'approved')}
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busy != null}
              className="text-xs rounded bg-amber-600/20 px-2 py-1 disabled:opacity-50"
              onClick={() => onReview(row.id, 'review')}
            >
              In review
            </button>
            <button
              type="button"
              disabled={busy != null}
              className="text-xs rounded bg-red-600/20 px-2 py-1 disabled:opacity-50"
              onClick={() => onReview(row.id, 'rejected')}
            >
              Reject
            </button>
          </div>
          {row.program !== 'reseller' && row.status === 'approved' && (
            <p className="text-xs text-muted-foreground">
              Desk opens after approval. Authorization as a reseller is not used for this program.
            </p>
          )}
          {showAuthorize && canStaffAuthorize(row) && (
            <div className="flex flex-wrap gap-2 items-end pt-2">
              <label className="text-xs space-y-1">
                Margin %
                <input
                  value={authorize.id === row.id ? authorize.margin : '20'}
                  onChange={(e) => setAuthorize({ id: row.id, margin: e.target.value, creditInr: authorize.id === row.id ? authorize.creditInr : '10000' })}
                  className="block rounded border border-border bg-background px-2 py-1"
                />
              </label>
              <label className="text-xs space-y-1">
                Credit ₹
                <input
                  value={authorize.id === row.id ? authorize.creditInr : '10000'}
                  onChange={(e) => setAuthorize({ id: row.id, margin: authorize.id === row.id ? authorize.margin : '20', creditInr: e.target.value })}
                  className="block rounded border border-border bg-background px-2 py-1"
                />
              </label>
              <button
                type="button"
                disabled={busy != null}
                className="text-xs rounded bg-signal/20 px-2 py-1 font-semibold disabled:opacity-50"
                onClick={() => onAuthorize(row)}
              >
                Authorize reseller
              </button>
            </div>
          )}
        </article>
      ))}
      <DeskPager desk={deskPartnerApps} />
    </section>
  );
}
