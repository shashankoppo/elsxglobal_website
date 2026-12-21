'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search, Trash2, Pause, Play, AlertTriangle } from 'lucide-react';
import { adminFetch } from './admin-fetch';

export type CloudResourceKind =
  | 'workers'
  | 'storage'
  | 'dns_zones'
  | 'dns_records'
  | 'tunnels'
  | 'containers'
  | 'databases'
  | 'pages'
  | 'kv'
  | 'queues'
  | 'ai_providers'
  | 'hosting_services'
  | 'cdn'
  | 'waf'
  | 'onion';

const KIND_META: Record<
  CloudResourceKind,
  { title: string; subtitle: string; primary: string; secondary?: string; statusKey?: string }
> = {
  workers: {
    title: 'Edge Workers',
    subtitle: 'Tenant V8 isolates — deploy, suspend, and inspect routes from the control plane.',
    primary: 'name',
    secondary: 'route_pattern',
    statusKey: 'status',
  },
  storage: {
    title: 'Object Storage (VaultR2)',
    subtitle: 'S3-compatible buckets across tenants. Zero-egress policy is product-level, not free SKU.',
    primary: 'name',
    secondary: 'region',
    statusKey: 'status',
  },
  dns_zones: {
    title: 'DNS Zones',
    subtitle: 'Authoritative zones. Records managed per zone.',
    primary: 'name',
    secondary: 'nameservers',
    statusKey: 'status',
  },
  dns_records: {
    title: 'DNS Records',
    subtitle: 'A/AAAA/CNAME/MX/TXT across all zones.',
    primary: 'name',
    secondary: 'type',
    statusKey: 'status',
  },
  tunnels: {
    title: 'VaultTunnels',
    subtitle: 'Zero-trust ingress tunnels — tokens are server-issued only.',
    primary: 'name',
    secondary: 'hostname',
    statusKey: 'status',
  },
  containers: {
    title: 'VaultContainers',
    subtitle: 'k3s namespaces and workload quotas per tenant.',
    primary: 'name',
    secondary: 'namespace',
    statusKey: 'status',
  },
  databases: {
    title: 'Managed Databases',
    subtitle: 'PostgreSQL / MySQL instances linked to hosting orders.',
    primary: 'name',
    secondary: 'engine',
    statusKey: 'status',
  },
  pages: {
    title: 'VaultPages',
    subtitle: 'Static / SSR projects and deployment status.',
    primary: 'name',
    secondary: 'domain',
    statusKey: 'status',
  },
  kv: {
    title: 'VaultKV Namespaces',
    subtitle: 'Global key-value namespaces.',
    primary: 'name',
    secondary: 'region',
    statusKey: 'status',
  },
  queues: {
    title: 'VaultQueues',
    subtitle: 'Async job queues and delivery state.',
    primary: 'name',
    secondary: 'visibility_timeout',
    statusKey: 'status',
  },
  ai_providers: {
    title: 'AI Gateway Providers',
    subtitle:
      'Platform inventory (cloud_ai_providers). Use AI Gateway → Sync models after LiteLLM auth succeeds. Empty until synced — nothing is simulated.',
    primary: 'provider_name',
    secondary: 'default_model',
    statusKey: 'status',
  },
  hosting_services: {
    title: 'Hosting Services (power ops)',
    subtitle:
      'Adapter-backed start/restart/suspend/snapshot/terminate via ProvisioningEngine (Proxmox/Hestia/Ptero/Cyber). Empty = no services yet.',
    primary: 'plan_name',
    secondary: 'hostname',
    statusKey: 'status',
  },
  cdn: {
    title: 'VaultCDN policies',
    subtitle:
      'Policy-plane rows only. Edge push stays manual/partner until the CDN connector is live — empty is honest.',
    primary: 'name',
    secondary: 'domain',
    statusKey: 'status',
  },
  waf: {
    title: 'VaultWAF policies',
    subtitle:
      'Detect/block ruleset metadata. Not a global scrubbing network until the edge WAF adapter is online.',
    primary: 'name',
    secondary: 'mode',
    statusKey: 'status',
  },
  onion: {
    title: 'Onion hosting requests',
    subtitle:
      'Privacy ingress requests. This console does not operate Tor relays — staff fulfill or decline manually.',
    primary: 'name',
    secondary: 'onion_hostname',
    statusKey: 'status',
  },
};

export function CloudResourceConsole({
  kind,
  showToast,
}: {
  kind: CloudResourceKind;
  showToast: (t: 'success' | 'error', m: string) => void;
}) {
  const meta = KIND_META[kind];
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await adminFetch('list-cloud-resources', { resource: kind });
    if (res.ok) {
      const data = await res.json();
      setRows(Array.isArray(data.data) ? data.data : []);
    } else {
      const err = await res.json().catch(() => ({}));
      const msg = String((err as { error?: string }).error || '').trim();
      // Avoid scary "DB unreachable" toasts when inventory simply failed a soft load.
      showToast(
        'error',
        msg && !/temporarily unreachable/i.test(msg)
          ? msg
          : `Could not refresh ${meta.title}. Retry in a moment.`
      );
      setRows([]);
    }
    setLoading(false);
  }, [kind, meta.title, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!q.trim()) return rows;
    const needle = q.toLowerCase();
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(needle));
  }, [rows, q]);

  const setStatus = async (id: string, status: string) => {
    setBusyId(id);
    const res = await adminFetch('update-cloud-resource', { resource: kind, id, updates: { status } });
    if (res.ok) {
      showToast('success', `Updated to ${status}`);
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', (err as { error?: string }).error || 'Update failed');
    }
    setBusyId(null);
  };

  /** Adapter-backed power for hosting_services — not a DB status flip. */
  const power = async (id: string, command: 'start' | 'restart' | 'stop' | 'suspend' | 'snapshot' | 'terminate') => {
    if (kind !== 'hosting_services') return;
    if (command === 'terminate' && !confirm('Terminate via ProvisioningEngine? Destructive — prefer Tier 3 queue for AI-driven terminates.')) {
      return;
    }
    setBusyId(id);
    const res = await adminFetch('admin-service-power', {
      serviceId: id,
      command,
      snapshotName: command === 'snapshot' ? `admin_${Date.now()}` : undefined,
    });
    if (res.ok) {
      showToast('success', `Power ${command} sent to adapter`);
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', (err as { error?: string }).error || `Power ${command} failed`);
    }
    setBusyId(null);
  };

  const remove = async (id: string) => {
    if (!confirm('Permanently delete this resource? This cannot be undone.')) return;
    setBusyId(id);
    const res = await adminFetch('delete-cloud-resource', { resource: kind, id });
    if (res.ok) {
      showToast('success', 'Resource deleted');
      setSelected(null);
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast('error', (err as { error?: string }).error || 'Delete failed');
    }
    setBusyId(null);
  };

  const primaryOf = (r: Record<string, unknown>) =>
    String(r[meta.primary] ?? r.name ?? r.id ?? '—');
  const secondaryOf = (r: Record<string, unknown>) => {
    if (!meta.secondary) return '';
    const v = r[meta.secondary];
    if (Array.isArray(v)) return v.join(', ');
    return v != null ? String(v) : '';
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-border/50">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{meta.title}</h1>
          <p className="text-[13px] text-muted-foreground mt-1 max-w-2xl">{meta.subtitle}</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Live rows from the database via admin API. Empty means nothing provisioned yet — not a demo.
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted hover:bg-muted/80 text-[13px] font-medium"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: 'Total', value: rows.length },
          {
            label: 'Active',
            value: rows.filter((r) => {
              const s = String(r.status || '').toLowerCase();
              return s === 'active' || s === 'running' || s === 'operational' || s === 'ready';
            }).length,
          },
          {
            label: 'Suspended',
            value: rows.filter((r) => String(r.status || '').toLowerCase().includes('suspend')).length,
          },
          {
            label: 'Other',
            value: rows.filter((r) => {
              const s = String(r.status || '').toLowerCase();
              return (
                s &&
                s !== 'active' &&
                s !== 'running' &&
                s !== 'operational' &&
                s !== 'ready' &&
                !s.includes('suspend')
              );
            }).length,
          },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border border-border/50 bg-muted/10 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{s.label}</p>
            <p className="text-lg font-semibold text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Filter ${meta.title.toLowerCase()}…`}
          className="w-full pl-8 pr-3 py-1.5 rounded-md bg-background border border-border text-[13px]"
        />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/50 p-12 text-center bg-muted/5">
          <AlertTriangle className="h-8 w-8 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-[13px] text-muted-foreground">
            No {meta.title.toLowerCase()} in the database yet. Empty is correct — nothing is simulated.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-3">
          <div className="rounded-lg border border-border bg-background overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Resource</th>
                    <th className="px-3 py-2 font-medium">Tenant</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="text-[12px]">
                  {filtered.map((r) => {
                    const id = String(r.id);
                    const status = String(r[meta.statusKey || 'status'] || '—');
                    return (
                      <tr
                        key={id}
                        className={`border-b border-border/30 hover:bg-muted/10 cursor-pointer ${selected?.id === r.id ? 'bg-primary/5' : ''}`}
                        onClick={() => setSelected(r)}
                      >
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-foreground">{primaryOf(r)}</p>
                          <p className="text-[11px] text-muted-foreground font-mono truncate max-w-[240px]">
                            {secondaryOf(r) || id.slice(0, 8)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[10px] text-muted-foreground">
                          {String(r.tenant_id || r.user_id || '—').slice(0, 8)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-muted/40">
                            {status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex gap-1 flex-wrap justify-end">
                            {kind === 'hosting_services' ? (
                              <>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => power(id, 'start')}
                                  className="p-1 rounded bg-green-500/10 text-green-600"
                                  title="Start / unsuspend (adapter)"
                                >
                                  <Play className="h-3 w-3" />
                                </button>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => power(id, 'restart')}
                                  className="px-1.5 py-1 rounded bg-cyan-500/10 text-cyan-700 text-[10px] font-semibold"
                                  title="Restart (adapter)"
                                >
                                  Re
                                </button>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => power(id, 'suspend')}
                                  className="p-1 rounded bg-amber-500/10 text-amber-700"
                                  title="Suspend (adapter)"
                                >
                                  <Pause className="h-3 w-3" />
                                </button>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => power(id, 'snapshot')}
                                  className="px-1.5 py-1 rounded bg-violet-500/10 text-violet-700 text-[10px] font-semibold"
                                  title="Snapshot (Proxmox; panels may refuse)"
                                >
                                  Snap
                                </button>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => power(id, 'terminate')}
                                  className="p-1 rounded bg-red-500/10 text-red-600"
                                  title="Terminate (adapter)"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => setStatus(id, 'active')}
                                  className="p-1 rounded bg-green-500/10 text-green-600"
                                  title="Activate (DB status)"
                                >
                                  <Play className="h-3 w-3" />
                                </button>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => setStatus(id, 'suspended')}
                                  className="p-1 rounded bg-amber-500/10 text-amber-700"
                                  title="Suspend (DB status)"
                                >
                                  <Pause className="h-3 w-3" />
                                </button>
                                <button
                                  disabled={busyId === id}
                                  onClick={() => remove(id)}
                                  className="p-1 rounded bg-red-500/10 text-red-600"
                                  title="Delete row"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-background p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-muted-foreground py-8 text-center">Select a row for precise resource detail.</p>
            ) : (
              <div className="space-y-2">
                <h2 className="text-[14px] font-semibold">{primaryOf(selected)}</h2>
                <p className="text-[11px] font-mono text-muted-foreground break-all">{String(selected.id)}</p>
                <pre className="text-[11px] font-mono bg-muted/20 border border-border/50 rounded-md p-2 overflow-auto max-h-[420px] whitespace-pre-wrap">
                  {JSON.stringify(selected, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
