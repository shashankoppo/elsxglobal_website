'use client';

import { useCallback, useEffect, useState } from 'react';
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

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Partner apply desk</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Apply as a reseller, infrastructure collaborator, or delivery partner. This signed-in desk
          shows pending, approved, authorized, and rejected states. Approval is not authorization.
        </p>
        <p className="text-xs text-muted-foreground mt-2 space-x-2">
          <a href="/portal/partners/settings" className="text-signal underline">
            Collaboration settings
          </a>
          <span>·</span>
          <a href="/portal/deal-room" className="text-signal underline">
            Deal rooms and VaultVDR
          </a>
          <span>·</span>
          <a href="/portal/reseller" className="text-signal underline">
            Reseller console
          </a>
        </p>
      </div>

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
              <p className="text-xs text-muted-foreground">{deskStateCopy(row.deskState)}</p>
              {row.review_note && <p className="text-xs text-muted-foreground">Staff note: {row.review_note}</p>}
              {row.deskState === 'approved' && (
                <p className="text-xs text-muted-foreground">
                  {PARTNER_PROGRAMS.find((program) => program.id === row.program)?.summary}
                </p>
              )}
              {row.officeOpen && (
                <a href="/portal/reseller" className="text-xs text-signal underline">
                  Open reseller office
                </a>
              )}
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
