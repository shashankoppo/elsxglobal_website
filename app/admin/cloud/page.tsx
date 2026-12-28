'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAdmin } from '../layout-client';
import { adminFetch } from '../components/admin-fetch';
import { Loader2, Zap, HardDrive, Network, Lock, Server, Database, Globe, Bot } from 'lucide-react';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';

const PRODUCTS = [
  { kind: 'workers', label: 'Edge Workers', href: '/admin/workers/', icon: Zap },
  { kind: 'storage', label: 'VaultR2', href: '/admin/storage/', icon: HardDrive },
  { kind: 'dns_zones', label: 'DNS Zones', href: '/admin/dns/', icon: Network },
  { kind: 'tunnels', label: 'Tunnels', href: '/admin/tunnels/', icon: Lock },
  { kind: 'containers', label: 'Containers', href: '/admin/containers/', icon: Server },
  { kind: 'databases', label: 'Managed DB', href: '/admin/databases/', icon: Database },
  { kind: 'pages', label: 'VaultPages', href: '/admin/pages/', icon: Globe },
  { kind: 'kv', label: 'VaultKV', href: '/admin/kv/', icon: Database },
  { kind: 'queues', label: 'VaultQueues', href: '/admin/queues/', icon: Server },
  { kind: 'ai_providers', label: 'AI Gateway', href: '/admin/ai-governance/', icon: Bot },
] as const;

export default function AdminCloudOverviewPage() {
  const context = useAdmin();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: Record<string, number> = {};
      await Promise.all(
        PRODUCTS.map(async (p) => {
          const res = await adminFetch('list-cloud-resources', { resource: p.kind });
          if (res.ok) {
            const data = await res.json();
            next[p.kind] = Array.isArray(data.data) ? data.data.length : 0;
          } else next[p.kind] = 0;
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

  if (!context) return null;

  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title="Fleet overview"
        description="Live resource counts from PostgreSQL. Zero means empty inventory, never demo rows."
        breadcrumbs={[{ href: '/admin/overview/', label: 'Admin' }, { label: 'Fleet overview' }]}
        metrics={PRODUCTS.map((p) => ({ label: p.label, value: loading ? '—' : counts[p.kind] ?? 0 }))}
      />
      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRODUCTS.map((p) => (
            <Link
              key={p.kind}
              href={p.href}
              className="rounded-lg border border-border bg-background p-4 hover:border-primary/40 transition-colors"
            >
              <div className="flex items-center gap-2 mb-3">
                <p.icon className="h-4 w-4 text-primary" />
                <span className="text-[13px] font-semibold">{p.label}</span>
              </div>
              <p className="text-2xl font-semibold">{counts[p.kind] ?? 0}</p>
              <p className="text-[11px] text-muted-foreground mt-1">Open console →</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
