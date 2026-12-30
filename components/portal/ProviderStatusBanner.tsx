'use client';

export function ProviderStatusBanner({
  connected,
  provider,
  detail,
}: {
  connected: boolean;
  provider: string;
  detail: string;
}) {
  if (connected) {
    return (
      <div className="rounded border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-secondary-v4">
        <span className="font-medium text-text-primary-v4">{provider} connected.</span> {detail}
      </div>
    );
  }
  return (
    <div className="rounded border border-hairline bg-ink-surface px-3 py-2 text-xs text-text-secondary-v4">
      <span className="font-medium text-text-primary-v4">Provider not connected.</span> {detail} This desk still
      runs on the in-process store for this deployment. Usage is not blocked.
    </div>
  );
}

export function HonestMeter({
  label,
  value,
  unavailable = 'Unavailable',
}: {
  label: string;
  value: string | number | null | undefined;
  unavailable?: string;
}) {
  const shown = value === null || value === undefined || value === '' ? unavailable : String(value);
  return (
    <div className="rounded border border-hairline px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-text-muted-v4">{label}</div>
      <div className="mt-1 text-sm font-medium text-text-primary-v4">{shown}</div>
    </div>
  );
}
