'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';
import { canStaffAuthorize } from '@/lib/modules/partner-apply/states';
import { partnerTaxIdentityLabel } from '@/lib/modules/partner-apply/tax-labels';
import type { PartnerApplicationRecord } from '@/lib/modules/partner-apply/types';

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
};

export default function AdminPartnersPage() {
  const [rows, setRows] = useState<PartnerApplicationRecord[]>([]);
  const [resellers, setResellers] = useState<ResellerRow[]>([]);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [payout, setPayout] = useState({ resellerId: '', amountPaise: '', note: '' });

  async function load() {
    const [appsRes, resRes] = await Promise.all([
      adminFetch('list-partner-applications'),
      adminFetch('list-resellers'),
    ]);
    const appsJson = await appsRes.json().catch(() => ({}));
    const resJson = await resRes.json().catch(() => ({}));
    setRows((appsJson as { applications?: PartnerApplicationRecord[] }).applications || []);
    setResellers((resJson as { resellers?: ResellerRow[] }).resellers || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function review(id: string, status: 'approved' | 'rejected' | 'review') {
    setBusy(`${status}-${id}`);
    const res = await adminFetch('review-partner-application', { id, status, review_note: note });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Update failed');
      return;
    }
    setMsg(`Marked ${status}. Authorization remains a separate action.`);
    await load();
  }

  async function authorizeReseller(row: PartnerApplicationRecord) {
    setBusy(`auth-${row.id}`);
    const res = await adminFetch('authorize-partner-application', { id: row.id });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Authorize failed — contact must already be a portal user');
      return;
    }
    setMsg(`Reseller authorized for ${row.contact_email}. Margins live in Billing → Resellers.`);
    await load();
  }

  const pending = rows.filter((r) => r.status === 'pending' || r.status === 'review');
  const approved = rows.filter((r) => r.status === 'approved');
  const decided = rows.filter((r) => r.status === 'authorized' || r.status === 'rejected');

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-xl font-semibold">Partner authorize desk</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review reseller, infrastructure, and delivery applications first. Approving records the
          decision. <strong className="font-medium text-foreground">Authorize reseller</strong> is a
          separate action that opens the office. The contact email must already be a portal user.
          India records require GSTIN. Day-to-day margins, credit, and customers:{' '}
          <a href="/admin/billing/?tab=resellers" className="text-signal underline">
            Billing → Resellers
          </a>
          .
        </p>
      </div>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Review note (optional, applied to the next review decision)"
        className="w-full rounded border border-border bg-background px-3 py-2 text-sm"
        rows={2}
      />

      <section className="rounded border border-border p-4 space-y-3">
        <h2 className="text-sm font-semibold">Active resellers ({resellers.length})</h2>
        {resellers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            None yet. Approve a reseller application, then Authorize reseller.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {resellers.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-3 gap-y-1 border-b border-border/40 pb-2 last:border-0">
                <span className="font-medium">{r.company_name || '—'}</span>
                <span className="text-muted-foreground">{r.contact_email}</span>
                <span className="font-mono text-xs text-muted-foreground">{r.id}</span>
                <span className="text-xs uppercase">{r.status}</span>
                <span className="text-xs text-muted-foreground">
                  {partnerTaxIdentityLabel(r.jurisdiction || 'IN')} {r.gst_number || r.tax_id || '—'} · margin{' '}
                  {r.margin_percent ?? '—'}% · payable ₹
                  {((Number(r.commission_payable_paise) || 0) / 100).toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {msg && <p className="text-sm">{msg}</p>}

      <ApplicationList
        title="Needs review"
        rows={pending}
        busy={busy}
        onReview={review}
        onAuthorize={authorizeReseller}
        showAuthorize={false}
      />
      <ApplicationList
        title="Approved — authorize separately"
        rows={approved}
        busy={busy}
        onReview={review}
        onAuthorize={authorizeReseller}
        showAuthorize
      />
      <ApplicationList
        title="Authorized or rejected"
        rows={decided}
        busy={busy}
        onReview={review}
        onAuthorize={authorizeReseller}
        showAuthorize={false}
      />
      {rows.length === 0 && <p className="text-sm text-muted-foreground">No applications yet.</p>}

      <form
        className="grid gap-2 sm:grid-cols-3 rounded border border-border p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!/^[0-9a-f-]{36}$/i.test(payout.resellerId)) {
            setMsg('Pick a reseller from the list — payouts use the reseller UUID, not GSTIN.');
            return;
          }
          const res = await fetch('/api/reseller/console', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': crypto.randomUUID(),
            },
            body: JSON.stringify({
              action: 'record_payout',
              resellerId: payout.resellerId,
              amountPaise: Number(payout.amountPaise),
              note: payout.note,
            }),
          });
          const json = await res.json().catch(() => ({}));
          setMsg(json.message || json.error || 'Payout was not recorded');
          if (res.ok) {
            setPayout({ resellerId: payout.resellerId, amountPaise: '', note: '' });
            await load();
          }
        }}
      >
        <h2 className="sm:col-span-3 text-sm font-semibold">Record a reseller payout</h2>
        <p className="sm:col-span-3 text-xs text-muted-foreground">
          Use the reseller UUID (dropdown). Tax identity on the application card is not the payout key.
          Automatic bank transfer is not shipped.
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
              {(r.company_name || r.contact_email || r.id).slice(0, 48)} · {r.id.slice(0, 8)}…
            </option>
          ))}
        </select>
        <input
          required
          value={payout.amountPaise}
          onChange={(e) => setPayout({ ...payout, amountPaise: e.target.value })}
          placeholder="Amount in paise (148000 = ₹1,480)"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          required
          minLength={8}
          value={payout.note}
          onChange={(e) => setPayout({ ...payout, note: e.target.value })}
          placeholder="What was paid, and how"
          className="rounded border border-border bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="sm:col-span-3 w-fit rounded bg-signal px-3 py-2 text-sm font-semibold text-black">
          Record payout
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
}: {
  title: string;
  rows: PartnerApplicationRecord[];
  busy: string | null;
  onReview: (id: string, status: 'approved' | 'rejected' | 'review') => void;
  onAuthorize: (row: PartnerApplicationRecord) => void;
  showAuthorize: boolean;
}) {
  if (rows.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.map((row) => (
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
            {showAuthorize && canStaffAuthorize(row) && (
              <button
                type="button"
                disabled={busy != null}
                className="text-xs rounded bg-signal/20 px-2 py-1 font-semibold disabled:opacity-50"
                onClick={() => onAuthorize(row)}
              >
                Authorize reseller
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
