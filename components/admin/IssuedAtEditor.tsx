'use client';

import { fromDatetimeLocalValue, toDatetimeLocalValue } from '@/lib/admin/createdAt';

export function IssuedAtEditor({
  createdAt,
  issuedAt,
  onChange,
  onSave,
  saving,
}: {
  createdAt: unknown;
  issuedAt: unknown;
  onChange: (iso: string) => void;
  onSave?: () => void;
  saving?: boolean;
}) {
  const createdLabel = createdAt ? new Date(String(createdAt)).toLocaleString('en-IN') : 'Not recorded';
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Created</p>
      <p className="text-[13px] font-mono text-foreground">{createdLabel}</p>
      <p className="text-[11px] text-muted-foreground">Created is the original record time and is not rewritten.</p>
      <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block pt-1">Issued</label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="datetime-local"
          step={1}
          value={toDatetimeLocalValue(issuedAt || createdAt)}
          onChange={(e) => onChange(fromDatetimeLocalValue(e.target.value))}
          className="bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono"
        />
        {onSave ? (
          <button
            type="button"
            disabled={saving || !(issuedAt || createdAt)}
            onClick={onSave}
            className="rounded-md border border-border px-3 py-1.5 text-[12px] hover:bg-muted/40 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save issued date'}
          </button>
        ) : null}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Issued is the commercial start or invoice date used for billing and renewal math. Activity log times stay on the save clock.
      </p>
    </div>
  );
}
