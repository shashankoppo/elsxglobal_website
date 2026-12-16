'use client';

import { useEffect, useState } from 'react';
import { PartnerApplyForm } from '@/components/partners/apply-form';
import { createClient } from '@/lib/supabase';
import { PARTNER_PROGRAMS } from '@/lib/partners/programs';

type Row = {
  id: string;
  program: string;
  company_name: string;
  status: string;
  jurisdiction: string;
  review_note?: string | null;
  created_at: string;
};

export default function PortalPartnersPage() {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from('partner_applications')
      .select('id, program, company_name, status, jurisdiction, review_note, created_at')
      .order('created_at', { ascending: false })
      .then(({ data }) => setRows((data as Row[]) || []));
  }, []);

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Partner programs</h1>
        <p className="text-sm text-muted-foreground mt-2">
          Apply as a reseller, infrastructure collaborator, or delivery partner. Your applications appear here when you are signed in.
        </p>
        <p className="text-xs text-muted-foreground mt-2 space-x-2">
          <a href="/portal/partners/settings" className="text-signal underline">
            Collaboration settings
          </a>
          <span>·</span>
          <a href="/portal/deal-room" className="text-signal underline">
            Deal rooms (ConeShare VDR)
          </a>
          <span>·</span>
          <a href="/portal/reseller" className="text-signal underline">
            Reseller console
          </a>
        </p>
      </div>
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="rounded border border-border px-4 py-3 text-sm space-y-2">
              <div className="flex justify-between gap-4">
                <span>{row.company_name} · {row.program} · {row.jurisdiction}</span>
                <span className="font-mono text-xs uppercase">{row.status}</span>
              </div>
              {row.status === 'approved' && (
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>{PARTNER_PROGRAMS.find((program) => program.id === row.program)?.summary}</p>
                  <p>Staff note: {row.review_note || 'No note yet.'}</p>
                  <p>This is the deal record. There is no separate contract upload.</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <PartnerApplyForm />
    </div>
  );
}
