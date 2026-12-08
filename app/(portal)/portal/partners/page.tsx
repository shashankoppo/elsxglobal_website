'use client';

import { useEffect, useState } from 'react';
import { PartnerApplyForm } from '@/components/partners/apply-form';
import { createClient } from '@/lib/supabase';

type Row = {
  id: string;
  program: string;
  company_name: string;
  status: string;
  jurisdiction: string;
  created_at: string;
};

export default function PortalPartnersPage() {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from('partner_applications')
      .select('id, program, company_name, status, jurisdiction, created_at')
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
      </div>
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="rounded border border-border px-4 py-3 text-sm flex justify-between gap-4">
              <span>{row.company_name} · {row.program} · {row.jurisdiction}</span>
              <span className="font-mono text-xs uppercase">{row.status}</span>
            </li>
          ))}
        </ul>
      )}
      <PartnerApplyForm />
    </div>
  );
}
