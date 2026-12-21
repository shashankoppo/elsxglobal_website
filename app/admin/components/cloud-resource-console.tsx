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

  const activeCount = rows.filter((r) => {
    const s = String(r.status || '').toLowerCase();
    return s === 'active' || s === 'running' || s === 'operational' || s === 'ready';
  }).length;
  const suspendedCount = rows.filter((r) =>
    String(r.status || '').toLowerCase().includes('suspend')
  ).length;
  const otherCount = rows.filter((r) => {
    const s = String(r.status || '').toLowerCase();
    return (
      s &&
      s !== 'active' &&
      s !== 'running' &&
      s !== 'operational' &&
      s !== 'ready' &&
      !s.includes('suspend')
    );
  }).length;

  return (
    <div className="space-y-3 console-page">
      <div className="console-header">
        <div>
          <h1>{meta.title}</h1>
          <p>{meta.subtitle} Live DB rows — empty means nothing provisioned.</p>
        </div>
        <button type="button" onClick={load} className="console-btn">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="console-stat-strip">
        {[
          { label: 'Total', value: rows.length },
          { label: 'Active', value: activeCount },
          { label: 'Suspended', value: suspendedCount },
          { label: 'Other', value: otherCount },
        ].map((s) => (
          <div key={s.label} className="stat">
            <span className="label">{s.label}</span>
            <span className="value">{s.value}</span>
          </div>
        ))}
      </div>

      <div className="console-toolbar">
        <label className="console-search">
          <Search aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Filter ${meta.title.toLowerCase()}…`}
            aria-label={`Filter ${meta.title}`}
          />
        </label>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="console-empty">
          <AlertTriangle className="h-5 w-5 text-text-muted-v4 mb-1" />
          <p className="title">No {meta.title.toLowerCase()}</p>
          <p className="hint">Empty is correct — nothing is simulated.</p>
        </div>
      ) : (
        <div className="console-split">
          <div className="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Resource</th>
                  <th>Tenant</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const id = String(r.id);
                  const status = String(r[meta.statusKey || 'status'] || '—');
                  return (
                    <tr
                      key={id}
                      data-selected={selected?.id === r.id || undefined}
                      className="cursor-pointer"
                      onClick={() => setSelected(r)}
                    >
                      <td>
                        <p className="font-medium text-text-primary-v4">{primaryOf(r)}</p>
                        <p className="console-mono text-text-muted-v4 truncate max-w-[240px]">
                          {secondaryOf(r) || id.slice(0, 8)}
                        </p>
                      </td>
                      <td className="console-mono text-text-muted-v4">
                        {String(r.tenant_id || r.user_id || '—').slice(0, 8)}
                      </td>
                      <td>
                        <span className="console-chip">{status}</span>
                      </td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex gap-1 flex-wrap justify-end">
                          {kind === 'hosting_services' ? (
                            <>
                              <button disabled={busyId === id} onClick={() => power(id, 'start')} className="console-btn h-7 w-7 !px-0" title="Start">
                                <Play className="h-3 w-3" />
                              </button>
                              <button disabled={busyId === id} onClick={() => power(id, 'restart')} className="console-btn h-7 text-[10px]" title="Restart">
                                Re
                              </button>
                              <button disabled={busyId === id} onClick={() => power(id, 'suspend')} className="console-btn h-7 w-7 !px-0" title="Suspend">
                                <Pause className="h-3 w-3" />
                              </button>
                              <button disabled={busyId === id} onClick={() => power(id, 'snapshot')} className="console-btn h-7 text-[10px]" title="Snapshot">
                                Snap
                              </button>
                              <button disabled={busyId === id} onClick={() => power(id, 'terminate')} className="console-btn h-7 w-7 !px-0" data-variant="danger" title="Terminate">
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button disabled={busyId === id} onClick={() => setStatus(id, 'active')} className="console-btn h-7 w-7 !px-0" title="Activate">
                                <Play className="h-3 w-3" />
                              </button>
                              <button disabled={busyId === id} onClick={() => setStatus(id, 'suspended')} className="console-btn h-7 w-7 !px-0" title="Suspend">
                                <Pause className="h-3 w-3" />
                              </button>
                              <button disabled={busyId === id} onClick={() => remove(id)} className="console-btn h-7 w-7 !px-0" data-variant="danger" title="Delete">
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

          <div className="console-panel p-3 min-h-[280px]">
            {!selected ? (
              <p className="text-[12px] text-text-muted-v4 py-10 text-center">Select a row for detail.</p>
            ) : (
              <div className="space-y-2">
                <h2 className="text-[13px] font-semibold text-text-primary-v4">{primaryOf(selected)}</h2>
                <p className="console-mono text-text-muted-v4 break-all">{String(selected.id)}</p>
                <pre className="console-mono bg-muted/25 border border-hairline rounded p-2 overflow-auto max-h-[420px] whitespace-pre-wrap text-text-secondary-v4">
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
