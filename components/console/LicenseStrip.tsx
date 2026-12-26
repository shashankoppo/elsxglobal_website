'use client';

export type LicenseStripModel = {
  product: string;
  status?: string | null;
  tier?: string | null;
  expiresAt?: string | null;
  seats?: number | null;
  allowed?: boolean | null;
};

function formatWhen(value?: string | null) {
  if (!value) return 'No expiry on file';
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString('en-IN');
}

export function LicenseStrip({ license }: { license: LicenseStripModel | null }) {
  if (!license) {
    return (
      <div className="rounded border border-hairline bg-muted/20 px-3 py-2 text-[12px] text-text-muted-v4">
        No issued license on this account yet. Paid module SKUs mint a dated license after payment is claimed. Missing licenses block paid module actions.
      </div>
    );
  }

  const tone =
    license.allowed === false
      ? 'border-bad/40 bg-bad/10 text-bad'
      : license.status === 'grace'
        ? 'border-warn/40 bg-warn/10'
        : 'border-hairline bg-muted/20';

  return (
    <div className={`rounded border px-3 py-2 text-[12px] ${tone}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-medium text-text-primary-v4">{license.product}</span>
        <span>Status {license.status || 'unknown'}</span>
        <span>Tier {license.tier || 'starter'}</span>
        {license.seats != null ? <span>{license.seats} seats</span> : null}
        <span>Expires {formatWhen(license.expiresAt)}</span>
      </div>
    </div>
  );
}
