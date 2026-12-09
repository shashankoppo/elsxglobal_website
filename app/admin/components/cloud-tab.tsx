'use client';

import { Activity, Shield, Server } from 'lucide-react';

export function CloudTab({ showToast }: { showToast: (t: 'success' | 'error', m: string) => void }) {
  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-border/50">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Cloud and edge</h1>
        <p className="text-[13px] text-muted-foreground mt-1">
          PoP telemetry, bandwidth, and request rates are not published. Nothing on this screen is a live probe.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-5">
          <Activity className="h-4 w-4 text-muted-foreground mb-3" />
          <h2 className="text-sm font-semibold">Points of presence</h2>
          <p className="text-sm text-muted-foreground mt-2">
            No PoP directory is configured. City codes, latency, CPU, and bandwidth stay hidden until a probe exists.
          </p>
        </section>
        <section className="rounded-xl border border-border bg-card p-5">
          <Server className="h-4 w-4 text-muted-foreground mb-3" />
          <h2 className="text-sm font-semibold">Tenant quotas</h2>
          <p className="text-sm text-muted-foreground mt-2">
            Usage quotas are not published from this panel. Account limits come from the paid plan, not from a sample tenant.
          </p>
        </section>
        <section className="rounded-xl border border-border bg-card p-5">
          <Shield className="h-4 w-4 text-muted-foreground mb-3" />
          <h2 className="text-sm font-semibold">Attack telemetry</h2>
          <p className="text-sm text-muted-foreground mt-2">
            DDoS events are not published. Cache purge and BGP controls are not attached to a fleet.
          </p>
          <button
            type="button"
            onClick={() => showToast('error', 'No edge fleet is configured, so nothing was purged or reconverged.')}
            className="mt-4 px-3 py-1.5 rounded-md border border-border text-[12px] font-medium"
          >
            Fleet actions unavailable
          </button>
        </section>
      </div>
    </div>
  );
}
