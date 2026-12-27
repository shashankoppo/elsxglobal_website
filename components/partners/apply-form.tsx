'use client';

import { useState } from 'react';
import { PARTNER_PROGRAMS, type PartnerProgramId } from '@/lib/partners/programs';
import {
  PUBLIC_APPLY_RECEIVED,
  publicApplyClientError,
} from '@/lib/modules/partner-apply/public-errors';
import {
  partnerJurisdictionOptions,
  partnerTaxFieldLabel,
} from '@/lib/modules/partner-apply/tax-labels';

export function PartnerApplyForm({
  defaultProgram = 'reseller',
  signedInEmail,
  onSubmitted,
}: {
  defaultProgram?: PartnerProgramId;
  signedInEmail?: string;
  onSubmitted?: () => void;
}) {
  const [program, setProgram] = useState<PartnerProgramId>(defaultProgram);
  const [jurisdiction, setJurisdiction] = useState('IN');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setStatus(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch('/api/partners/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        program,
        company_name: form.get('company_name'),
        contact_name: form.get('contact_name'),
        contact_email: signedInEmail || form.get('contact_email'),
        jurisdiction,
        tax_id: form.get('tax_id'),
        website: form.get('website'),
        regions: form.get('regions'),
        capacity_summary: form.get('capacity_summary'),
        message: form.get('message'),
      }),
    });
    const json = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) {
      setError((json as { error?: string }).error || publicApplyClientError(res.status));
      return;
    }
    setStatus(PUBLIC_APPLY_RECEIVED);
    e.currentTarget.reset();
    setJurisdiction('IN');
    onSubmitted?.();
  }

  const taxLabel = partnerTaxFieldLabel(jurisdiction);

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium mb-1">Program</label>
        <select
          value={program}
          onChange={(e) => setProgram(e.target.value as PartnerProgramId)}
          className="w-full rounded border border-hairline bg-ink-surface px-3 py-2 text-sm"
        >
          {PARTNER_PROGRAMS.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="company_name" required placeholder="Company" className="rounded border border-hairline bg-ink-surface px-3 py-2 text-sm" />
        <input name="contact_name" placeholder="Contact name" className="rounded border border-hairline bg-ink-surface px-3 py-2 text-sm" />
        <input
          name="contact_email"
          type="email"
          required
          defaultValue={signedInEmail || ''}
          readOnly={Boolean(signedInEmail)}
          placeholder="Work email"
          className="rounded border border-hairline bg-ink-surface px-3 py-2 text-sm"
        />
        <input name="website" placeholder="Website" className="rounded border border-hairline bg-ink-surface px-3 py-2 text-sm" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <select
          value={jurisdiction}
          onChange={(e) => setJurisdiction(e.target.value)}
          className="rounded border border-hairline bg-ink-surface px-3 py-2 text-sm"
        >
          {partnerJurisdictionOptions().map((j) => (
            <option key={j.code} value={j.code}>{j.label}</option>
          ))}
        </select>
        <input name="tax_id" required placeholder={taxLabel} className="rounded border border-hairline bg-ink-surface px-3 py-2 text-sm font-mono uppercase" />
      </div>
      <input
        name="regions"
        placeholder={program === 'infra' ? 'Regions and facilities you operate' : program === 'delivery' ? 'Regions your delivery team covers' : 'Regions you cover'}
        className="w-full rounded border border-hairline bg-ink-surface px-3 py-2 text-sm"
      />
      <textarea
        name="capacity_summary"
        placeholder={
          program === 'infra'
            ? 'Documented capacity, NOC contact, and what staff should review'
            : program === 'delivery'
              ? 'Named leads, security contact, and scoped delivery you can take'
              : 'Team, customers, or what you will sell'
        }
        rows={3}
        className="w-full rounded border border-hairline bg-ink-surface px-3 py-2 text-sm"
      />
      <textarea name="message" placeholder="Why this program" rows={3} className="w-full rounded border border-hairline bg-ink-surface px-3 py-2 text-sm" />
      <p className="text-[11px] text-text-muted-v4">
        Submitting stores a pending application for staff review. India uses GSTIN. Other countries use their local tax id (TRN, EIN, VAT, ABN, UEN). Applying does not unlock the reseller office. Approved infrastructure and delivery programs open a signed-in desk. Checkout stays on VaultHost at registry list prices.
      </p>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {status && <p className="text-sm text-green-400">{status}</p>}
      <button type="submit" disabled={pending} className="rounded bg-signal px-4 py-2 text-sm font-semibold text-black disabled:opacity-60">
        {pending ? 'Sending…' : 'Submit application'}
      </button>
    </form>
  );
}
