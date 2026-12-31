export default function StatusLoading() {
  return (
    <div className="v4-page">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-4" role="status" aria-live="polite">
        <h1 className="text-4xl font-bold text-text-primary-v4">Platform Status</h1>
        <p className="text-sm text-text-secondary-v4">Loading live probes from this deployment…</p>
        <div className="space-y-2" aria-hidden>
          <div className="h-16 rounded bg-muted/40" />
          <div className="h-8 rounded bg-muted/30" />
          <div className="h-8 rounded bg-muted/20" />
        </div>
      </div>
    </div>
  );
}
