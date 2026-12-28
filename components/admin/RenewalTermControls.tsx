'use client';

import { addRenewalTerm } from '@/lib/admin/renewalTerm';

const TERMS = [
  { label: '+1 month', months: 1 },
  { label: '+6 months', months: 6 },
  { label: '+1 year', years: 1 },
  { label: '+2 years', years: 2 },
  { label: '+5 years', years: 5 },
  { label: '+10 years', years: 10 },
];

export function RenewalTermControls({
  renewalDate,
  issuedAt,
  onChange,
}: {
  renewalDate: unknown;
  issuedAt: unknown;
  onChange: (iso: string) => void;
}) {
  const dateValue = renewalDate ? new Date(String(renewalDate)).toISOString().slice(0, 10) : '';
  const primary = TERMS.filter((term) => term.label === '+1 month' || term.label === '+1 year');
  const extra = TERMS.filter((term) => term.label !== '+1 month' && term.label !== '+1 year');
  return (
    <div className="space-y-2">
      <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">Renewal date</label>
      <input
        type="date"
        value={dateValue}
        onChange={(e) => onChange(new Date(e.target.value).toISOString())}
        className="w-full max-w-xs bg-background border border-border rounded-md px-3 py-1.5 text-[13px]"
      />
      <div className="flex flex-wrap gap-1.5">
        {primary.map((term) => (
          <button
            key={term.label}
            type="button"
            onClick={() => onChange(addRenewalTerm(renewalDate || issuedAt || new Date().toISOString(), term))}
            className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted/40"
          >
            {term.label}
          </button>
        ))}
      </div>
      <details className="text-[11px] text-muted-foreground">
        <summary className="cursor-pointer">More terms</summary>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {extra.map((term) => (
            <button
              key={term.label}
              type="button"
              onClick={() => onChange(addRenewalTerm(renewalDate || issuedAt || new Date().toISOString(), term))}
              className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted/40"
            >
              {term.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange(addRenewalTerm(issuedAt || new Date().toISOString(), { years: 1 }))}
            className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted/40"
          >
            1 year from issued
          </button>
        </div>
        <p className="mt-2">
          Term buttons extend the current renewal date. Domain SKUs can run 1–10 years. Collectors read this date.
        </p>
      </details>
    </div>
  );
}
