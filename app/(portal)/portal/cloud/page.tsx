'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Zap, HardDrive, Database, Globe, Bot, Lock, Layers, Loader2, Server, Box,
} from 'lucide-react';
import { ConsolePageHeader, ConsoleChip } from '@/components/console/ConsolePageHeader';

const CLOUD_SERVICES = [
  { id: 'workers', title: 'Edge Workers', desc: 'Serverless V8 isolates at the edge.', icon: Zap, href: '/portal/cloud/workers', api: '/api/cloud/workers', listKey: 'workers', badge: 'Compute' },
  { id: 'storage', title: 'VaultR2 Storage', desc: 'S3-compatible object storage.', icon: HardDrive, href: '/portal/cloud/storage', api: '/api/cloud/storage', listKey: 'buckets', badge: 'Storage' },
  { id: 'database', title: 'Managed / Edge SQL', desc: 'Managed databases for your workloads.', icon: Database, href: '/portal/cloud/database', api: '/api/cloud/managed-db', listKey: 'databases', badge: 'Database' },
  { id: 'dns', title: 'Managed DNS', desc: 'Authoritative DNS zones and records.', icon: Globe, href: '/portal/cloud/dns', api: '/api/cloud/dns', listKey: 'records', badge: 'Network' },
  { id: 'ai', title: 'VaultAI Gateway', desc: 'Unified AI provider routing.', icon: Bot, href: '/portal/cloud/ai', api: '/api/cloud/ai-gateway', listKey: 'providers', badge: 'AI' },
  { id: 'tunnels', title: 'VaultTunnels', desc: 'Zero-trust ingress without public IPs.', icon: Lock, href: '/portal/cloud/tunnels', api: '/api/cloud/tunnel', listKey: 'tunnels', badge: 'Security' },
  { id: 'containers', title: 'VaultContainers', desc: 'Managed k3s namespaces.', icon: Server, href: '/portal/cloud/containers', api: '/api/cloud/containers', listKey: 'namespaces', badge: 'Compute' },
  { id: 'queues', title: 'VaultQueues', desc: 'Async job queues.', icon: Box, href: '/portal/cloud/queues', api: '/api/cloud/queues', listKey: 'queues', badge: 'Compute' },
] as const;

export default function CloudOverviewPage() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="space-y-6">
      <ConsolePageHeader
        title="Cloud Control Plane"
        description="Live counts from your account. Empty products show zero — nothing is demo-filled."
        breadcrumbs={[
          { href: '/portal', label: 'Portal' },
          { label: 'Cloud' },
        ]}
        actions={
          <span className="console-chip" data-tone="signal">
            <Layers className="h-3 w-3" />
            {CLOUD_SERVICES.length} products
          </span>
        }
        metrics={[
          { label: 'Products', value: CLOUD_SERVICES.length },
          { label: 'With resources', value: loading ? '—' : provisioned, tone: 'signal' },
          { label: 'Total resources', value: loading ? '—' : total },
          { label: 'Inventory', value: loading ? '…' : 'Live', tone: 'good' },
        ]}
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-text-muted-v4" />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CLOUD_SERVICES.map((s) => (
            <Link
              key={s.id}
              href={s.href}
              className="console-panel p-4 hover:border-hairline-2 transition-colors group"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <s.icon className="h-3.5 w-3.5 text-signal" />
                  <ConsoleChip>{s.badge}</ConsoleChip>
                </div>
                <span className="text-[11px] text-text-muted-v4 opacity-0 group-hover:opacity-100 transition-opacity">
                  Open →
                </span>
              </div>
              <h2 className="text-[13px] font-semibold text-text-primary-v4">{s.title}</h2>
              <p className="text-[12px] text-text-muted-v4 mt-1 mb-3 leading-relaxed">{s.desc}</p>
              <p className="text-xl font-semibold tabular-nums text-text-primary-v4">{counts[s.id] ?? 0}</p>
              <p className="text-[10px] uppercase tracking-wider text-text-muted-v4 mt-1">Resources</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
