'use client';

import { AutoToolbar, DeskPager, useAutoDesk } from '../components/desk-kit';
import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '../components/admin-fetch';

type SurfaceRow = {
  id: string;
  label: string;
  subdomain: string | null;
  path: string | null;
  kind: string;
  purpose: string;
  dnsType: string;
  hostname: string | null;
  pathUrl: string | null;
  dnsRecord: {
    id: string;
    type: string;
    name: string;
    content: string;
    ttl: number;
  } | null;
};

export default function AdminSubdomainsPage() {
  const [apex, setApex] = useState('elsxglobal.com');
  const [surfaces, setSurfaces] = useState<SurfaceRow[]>([]);
  const [zoneOk, setZoneOk] = useState(false);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminFetch('list-platform-subdomains');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Failed to load platform hosts');
      setSurfaces([]);
    } else {
      setApex((json as { apex?: string }).apex || 'elsxglobal.com');
      setZoneOk(Boolean((json as { apexZone?: unknown }).apexZone));
      const rows = ((json as { surfaces?: SurfaceRow[] }).surfaces || []) as SurfaceRow[];
      setSurfaces(rows);
      const next: Record<string, string> = {};
      for (const s of rows) {
        next[s.id] = s.dnsRecord?.content || `www.${(json as { apex?: string }).apex || 'elsxglobal.com'}`;
      }
      setTargets(next);
      setMsg('');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function publish(surface: SurfaceRow) {
    if (!surface.hostname || surface.subdomain?.startsWith('*.')) {
      setMsg('Wildcard surfaces are provisioned per tenant product — use DNS Records for customer wildcards.');
      return;
    }
    setBusy(surface.id);
    const res = await adminFetch('upsert-platform-subdomain', {
      surfaceId: surface.id,
      type: surface.dnsType || 'CNAME',
      content: targets[surface.id] || '',
      ttl: 300,
    });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) {
      setMsg((json as { error?: string }).error || 'Publish failed');
      return;
    }
    setMsg(`Published ${(json as { hostname?: string }).hostname}`);
    await load();
  }

  const deskSubdomains = useAutoDesk(surfaces, 'subdomains', { source: surfaces });
  return (
    <div className="p-6 max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Platform subdomains</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Canonical hosts for {apex}. Path routes (/portal, /admin on www) and matching subdomains
          (portal.{apex}, admin.{apex}) are listed here. Publishing writes a DNS inventory row under the
          apex zone — Coolify / PowerDNS still need the same target on the live edge.
        </p>
      </div>

      <div
        className={`rounded-md border px-3 py-2 text-[13px] ${
          zoneOk ? 'border-green-500/30 bg-green-500/10 text-green-300' : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
        }`}
      >
        {zoneOk
          ? `Apex zone ${apex} is present in cloud_dns_zones.`
          : `Apex zone ${apex} is missing — first publish will create it, or add it under DNS Zones.`}{' '}
        <a href="/admin/dns/" className="underline">
          DNS Zones
        </a>{' '}
        ·{' '}
        <a href="/admin/dns-records/" className="underline">
          DNS Records
        </a>
      </div>

      {msg && <p className="text-sm">{msg}</p>}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="space-y-3">
          <AutoToolbar desk={deskSubdomains} />
          {deskSubdomains.visible.map((s) => (
            <article key={s.id} className="rounded border border-border p-4 space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <strong>{s.label}</strong>
                  <p className="text-xs text-muted-foreground mt-0.5">{s.purpose}</p>
                </div>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{s.kind}</span>
              </div>
              <p className="text-xs font-mono">
                {s.hostname || '—'}
                {s.pathUrl ? ` · path ${s.pathUrl}` : ''}
              </p>
              {s.dnsRecord ? (
                <p className="text-xs text-green-400/90 font-mono">
                  Live inventory: {s.dnsRecord.type} → {s.dnsRecord.content} (ttl {s.dnsRecord.ttl})
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">No DNS inventory row yet for this surface.</p>
              )}
              {!s.subdomain?.startsWith('*.') && s.hostname && (
                <div className="flex flex-wrap gap-2 items-center pt-1">
                  <input
                    value={targets[s.id] || ''}
                    onChange={(e) => setTargets({ ...targets, [s.id]: e.target.value })}
                    placeholder={`${s.dnsType} target (e.g. Coolify host or www.${apex})`}
                    className="flex-1 min-w-[220px] rounded border border-border bg-background px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="button"
                    disabled={busy === s.id}
                    onClick={() => void publish(s)}
                    className="rounded bg-signal px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                  >
                    {s.dnsRecord ? 'Update DNS row' : 'Publish DNS row'}
                  </button>
                </div>
              )}
            </article>
          ))}
          <DeskPager desk={deskSubdomains} />
        </div>
      )}
    </div>
  );
}
