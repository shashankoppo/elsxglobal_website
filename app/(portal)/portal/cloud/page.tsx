'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Zap, HardDrive, Database, Globe, Bot, Lock, Layers, Loader2, Server, Box,
} from 'lucide-react';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';
import { ConsoleEmpty, ConsoleToolbar } from '@/components/console/ConsoleKit';

const CLOUD_SERVICES = [
  { id: 'workers', title: 'Edge Workers', desc: 'Serverless V8 isolates at the edge.', icon: Zap, href: '/portal/cloud/workers', api: '/api/cloud/workers', listKey: 'workers', badge: 'Compute' },
  { id: 'storage', title: 'Object Storage', desc: 'S3-compatible object storage.', icon: HardDrive, href: '/portal/cloud/storage', api: '/api/cloud/storage', listKey: 'buckets', badge: 'Storage' },
  { id: 'database', title: 'Managed / Edge SQL', desc: 'Managed databases for your workloads.', icon: Database, href: '/portal/cloud/database', api: '/api/cloud/managed-db', listKey: 'databases', badge: 'Database' },
  { id: 'dns', title: 'Managed DNS', desc: 'Authoritative DNS zones and records.', icon: Globe, href: '/portal/cloud/dns', api: '/api/cloud/dns', listKey: 'records', badge: 'Network' },
  { id: 'ai', title: 'VaultAI Gateway', desc: 'Unified AI provider routing.', icon: Bot, href: '/portal/cloud/ai', api: '/api/cloud/ai-gateway', listKey: 'providers', badge: 'AI' },
  { id: 'tunnels', title: 'VaultTunnels', desc: 'Zero-trust ingress without public IPs.', icon: Lock, href: '/portal/cloud/tunnels', api: '/api/cloud/tunnel', listKey: 'tunnels', badge: 'Security' },
  { id: 'containers', title: 'VaultContainers', desc: 'Namespace inventory. Orchestrator runtime is reported separately.', icon: Server, href: '/portal/cloud/containers', api: '/api/cloud/containers', listKey: 'namespaces', badge: 'Compute' },
  { id: 'queues', title: 'VaultQueues', desc: 'Async job queues.', icon: Box, href: '/portal/cloud/queues', api: '/api/cloud/queues', listKey: 'queues', badge: 'Compute' },
] as const;

export default function CloudOverviewPage() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: Record<string, number> = {};
      await Promise.all(
        CLOUD_SERVICES.map(async (s) => {
          try {
            const res = await fetch(s.api);
            if (!res.ok) {
              next[s.id] = 0;
              return;
            }
            const data = await res.json();
            const list =
              data[s.listKey] ||
              data.data?.[s.listKey] ||
              data.data ||
              data.projects ||
              [];
            next[s.id] = Array.isArray(list) ? list.length : 0;
          } catch {
            next[s.id] = 0;
          }
        })
      );
      if (!cancelled) {
        setCounts(next);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const total = useMemo(
    () => Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0),
    [counts]
  );
  const provisioned = useMemo(
    () => Object.values(counts).filter((n) => Number(n) > 0).length,
    [counts]
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return CLOUD_SERVICES;
    return CLOUD_SERVICES.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.badge.toLowerCase().includes(q) ||
        s.desc.toLowerCase().includes(q)
    );
  }, [filter]);

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Cloud"
        description="Account inventory only — empty products stay at zero."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'Cloud' },
        ]}
        actions={
          <ConsoleChip tone="signal">
            <Layers className="h-3 w-3" />
            {CLOUD_SERVICES.length} services
          </ConsoleChip>
        }
        metrics={[
          { label: 'Services', value: CLOUD_SERVICES.length },
          { label: 'In use', value: loading ? '—' : provisioned, tone: 'signal' },
          { label: 'Resources', value: loading ? '—' : total },
          { label: 'Source', value: loading ? '…' : 'Live', tone: 'good' },
        ]}
      />

      <ConsoleToolbar
        search={filter}
        onSearchChange={setFilter}
        searchPlaceholder="Filter services…"
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-text-muted-v4" />
        </div>
      ) : filtered.length === 0 ? (
        <ConsoleEmpty title="No matching services" hint="Clear the filter to see the full catalog." />
      ) : (
        <div className="console-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Category</th>
                <th>Resources</th>
                <th className="text-right"> </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => {
                const n = counts[s.id] ?? 0;
                return (
                  <tr key={s.id}>
                    <td>
                      <div className="flex items-start gap-2.5 min-w-0">
                        <s.icon className="h-3.5 w-3.5 mt-0.5 text-signal shrink-0" />
                        <div className="min-w-0">
                          <Link href={s.href} className="row-link">
                            {s.title}
                          </Link>
                          <p className="text-[11.5px] text-text-muted-v4 mt-0.5 leading-snug">{s.desc}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <ConsoleChip>{s.badge}</ConsoleChip>
                    </td>
                    <td>
                      <span className="tabular-nums font-semibold text-text-primary-v4">{n}</span>
                    </td>
                    <td className="text-right">
                      <Link href={s.href} className="console-btn h-7 text-[11.5px]">
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
