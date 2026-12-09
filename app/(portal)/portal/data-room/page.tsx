import { CLAIMS_REGISTRY } from '@/lib/claims/registry';

const published = Object.values(CLAIMS_REGISTRY).filter((claim) => claim.status === 'verified' || claim.status === 'attested');

export default function DataRoomPage() {
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Data room</h1>
      <p className="text-sm text-muted-foreground">
        Only claims already marked verified or attested are listed. Financial statements, a cap table, and a deck are not in this room.
      </p>
      {published.map((claim) => (
        <article key={claim.id} className="rounded border border-border p-4">
          <h2 className="text-sm font-semibold">{claim.label}</h2>
          <p className="text-sm mt-1">{claim.value}</p>
          <p className="text-xs text-muted-foreground mt-1">{claim.status} · {claim.asOf} · {claim.owner}</p>
        </article>
      ))}
      {published.length === 0 && <p className="text-sm text-muted-foreground">No attested claims are published.</p>}
    </div>
  );
}
