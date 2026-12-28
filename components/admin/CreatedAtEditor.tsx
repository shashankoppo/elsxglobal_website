'use client';

import { fromDatetimeLocalValue, toDatetimeLocalValue } from '@/lib/admin/createdAt';

export function CreatedAtEditor({
  value,
  onChange,
  onSave,
  saving,
  hint = 'Changing this date updates the commercial record only. The staff activity log keeps the time you saved the correction.',
}: {
  value: unknown;
  onChange: (iso: string) => void;
  onSave?: () => void;
  saving?: boolean;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">Created</label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="datetime-local"
          step={1}
          value={toDatetimeLocalValue(value)}
          onChange={(e) => onChange(fromDatetimeLocalValue(e.target.value))}
          className="bg-background border border-border rounded-md px-3 py-1.5 text-[13px] font-mono"
        />
        {onSave ? (
          <button
            type="button"
            disabled={saving || !value}
            onClick={onSave}
            className="rounded-md border border-border px-3 py-1.5 text-[12px] hover:bg-muted/40 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save created date'}
          </button>
        ) : null}
      </div>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}
