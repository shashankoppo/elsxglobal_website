'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PartnerApplyForm } from '@/components/partners/apply-form';
import { PARTNER_PROGRAMS } from '@/lib/partners/programs';
import { deskStateCopy } from '@/lib/modules/partner-apply/states';
import type { PartnerApplyDeskRow, PartnerApplyDeskSnapshot } from '@/lib/modules/partner-apply/types';

export default function PortalPartnersPage() {
  const [desk, setDesk] = useState<PartnerApplyDeskSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/partners/applications');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError((json as { error?: string }).error || 'Unable to load applications');
      setDesk(null);
      return;
    }
    setLoadError(null);
    setDesk(((json as { data?: PartnerApplyDeskSnapshot }).data || null) as PartnerApplyDeskSnapshot | null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = desk?.applications || [];
  const openDesks = rows.filter((row) => row.deskOpen).length;
  const pending = rows.filter((row) => row.deskState === 'pending').length;

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold">Partner programs</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Apply as a reseller, infrastructure collaborator, or delivery partner. Approval and
          authorization stay separate. Approved infrastructure and delivery programs open an
          operations desk. Reseller offices open only after staff authorize the portal user.
        </p>
        <p className="text-xs text-muted-foreground mt-2 space-x-2">
          <Link href="/portal/partners/ops" className="text-signal underline">
            Operations desk
          </Link>
          <span>·</span>
          <Link href="/portal/partners/infra" className="text-signal underline">
            Infrastructure desk
          </Link>
          <span>·</span>
          <Link href="/portal/partners/delivery" className="text-signal underline">
            Delivery desk
          </Link>
          <span>·</span>
          <Link href="/portal/partners/settings" className="text-signal underline">
            Collaboration settings
          </Link>
          <span>·</span>
          <Link href="/portal/deal-room" className="text-signal underline">
            Deal rooms and VaultVDR
          </Link>
          <span>·</span>
          <Link href="/portal/reseller" className="text-signal underline">
            Reseller console
          </Link>
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <article className="rounded border border-border p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Applications</p>
          <p className="text-2xl font-semibold mt-1">{rows.length}</p>
        </article>
        <article className="rounded border border-border p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Pending review</p>
          <p className="text-2xl font-semibold mt-1">{pending}</p>
        </article>
        <article className="rounded border border-border p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Open desks</p>
          <p className="text-2xl font-semibold mt-1">{openDesks}</p>
        </article>
      </section>

      {loadError && <p className="text-sm text-red-400">{loadError}</p>}

      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row: PartnerApplyDeskRow) => (
            <li key={row.id} className="rounded border border-border px-4 py-3 text-sm space-y-2">
              <div className="flex justify-between gap-4">
                <span>
                  {row.company_name} · {row.program} · {row.jurisdiction} · {row.taxIdentityLabel}{' '}
                  {row.taxIdentity}
                </span>
                <span className="font-mono text-xs uppercase">{row.deskState}</span>
              </div>
              <p className="text-xs text-muted-foreground">{deskStateCopy(row.deskState, row.program)}</p>
              {row.review_note && <p className="text-xs text-muted-foreground">Staff note: {row.review_note}</p>}
              {row.deskState === 'approved' && (
                <p className="text-xs text-muted-foreground">
                  {PARTNER_PROGRAMS.find((program) => program.id === row.program)?.summary}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                {row.officeOpen && (
                  <Link href="/portal/reseller" className="text-xs text-signal underline">
                    Open reseller office
                  </Link>
                )}
                {row.deskOpen && row.program === 'infra' && (
                  <Link href="/portal/partners/infra" className="text-xs text-signal underline">
                    Open infrastructure desk
                  </Link>
                )}
                {row.deskOpen && row.program === 'delivery' && (
                  <Link href="/portal/partners/delivery" className="text-xs text-signal underline">
                    Open delivery desk
                  </Link>
                )}
                {row.deskOpen && (
                  <Link href="/portal/partners/ops" className="text-xs text-signal underline">
                    Open operations hub
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <PartnerApplyForm signedInEmail={desk?.email || undefined} onSubmitted={() => void load()} />
      <button type="button" onClick={() => void load()} className="text-xs text-signal underline">
        Refresh application states
      </button>
    </div>
  );
}
