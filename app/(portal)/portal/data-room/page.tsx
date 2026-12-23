import Link from 'next/link';
import { getPublishedClaims } from '@/lib/claims';

const published = getPublishedClaims().filter(
  (claim) => claim.status === 'verified' || claim.status === 'estimated' || claim.status === 'target'
);

export default function DataRoomPage() {
  return (
    <div className="v4-page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary-v4">Published claims</h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
          These are the figures VaultHost is willing to put in writing. Financial statements, a cap table, and a deck are not in this room.
        </p>
        <p className="text-xs text-muted-foreground mt-2">
          Need a private discussion?{' '}
          <Link href="/portal/deal-room/" className="text-signal underline">
            Open a deal room
          </Link>
          .
        </p>
      </div>
      <ul className="space-y-3">
        {published.map((claim) => (
          <li key={claim.id} className="rounded-xl border border-hairline bg-ink-surface p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold text-text-primary-v4">{claim.label}</h2>
              <span className="text-[10px] uppercase tracking-wider text-signal">{claim.status}</span>
            </div>
            <p className="text-2xl font-bold text-text-primary-v4 mt-1">{String(claim.value)}</p>
            <p className="text-xs text-text-secondary-v4 mt-2">{claim.definition || claim.description}</p>
            <p className="text-[10px] text-text-muted-v4 mt-2">
              As of {claim.asOf} · review by {claim.reviewBy}
            </p>
          </li>
        ))}
      </ul>
      {published.length === 0 && (
        <p className="text-sm text-muted-foreground">No published claims yet.</p>
      )}
    </div>
  );
}
