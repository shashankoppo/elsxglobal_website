'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Zap, HardDrive, Database, Globe, Bot, Lock, Layers, Loader2, Server, Box,
} from 'lucide-react';

const CLOUD_SERVICES = [
  { id: 'workers', title: 'Edge Workers', desc: 'Serverless V8 isolates at the edge.', icon: Zap, href: '/portal/cloud/workers', api: '/api/cloud/workers', listKey: 'workers', badge: 'Compute' },
  { id: 'storage', title: 'VaultR2 Storage', desc: 'S3-compatible object storage.', icon: HardDrive, href: '/portal/cloud/storage', api: '/api/cloud/storage', listKey: 'buckets', badge: 'Storage' },
  { id: 'database', title: 'Managed / Edge SQL', desc: 'Managed databases for your workloads.', icon: Database, href: '/portal/cloud/database', api: '/api/cloud/managed-db', listKey: 'databases', badge: 'Database' },
  { id: 'dns', title: 'Anycast DNS', desc: 'Authoritative DNS zones and records.', icon: Globe, href: '/portal/cloud/dns', api: '/api/cloud/dns', listKey: 'records', badge: 'Network' },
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

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-border bg-gradient-to-br from-muted/30 to-background p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-2">
          <Layers className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-semibold">Cloud Control Plane</h1>
        </div>
        <p className="text-sm text-muted-foreground max-w-2xl">
          Live counts from your account. Empty products show zero — nothing is demo-filled.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CLOUD_SERVICES.map((s) => (
            <Link
              key={s.id}
              href={s.href}
              className="rounded-xl border border-border bg-background p-5 hover:border-primary/40 transition-colors"
            >
              <div className="flex items-center gap-2 mb-2">
                <s.icon className="h-4 w-4 text-primary" />
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{s.badge}</span>
              </div>
              <h2 className="font-semibold text-foreground">{s.title}</h2>
              <p className="text-[13px] text-muted-foreground mt-1 mb-4">{s.desc}</p>
              <p className="text-2xl font-semibold">{counts[s.id] ?? 0}</p>
              <p className="text-[11px] text-muted-foreground mt-1">Active resources · Open →</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
