'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function NetworkRoutesConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'network-routes',
        title: 'Routes',
        href: '/portal/desk/network-routes',
        honesty: 'Published path routes for VaultHost tunnels and origins are saved on this account. Reachability is a probe of the saved origin. This is not a VPC router.',
        provider: 'Route record store',
        createLabel: 'Save route',
        emptyTitle: 'No routes',
        emptyHint: 'Save a path, origin, and hostname, then probe the origin.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'routes', label: 'Routes' },
          { id: 'health', label: 'Health' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'path', label: 'Path', placeholder: '/api' },
          { key: 'origin', label: 'Origin', placeholder: 'origin.example.com' },
          { key: 'hostname', label: 'Hostname', placeholder: 'app.example.com' },
        ],
        meters: [
          { label: 'Routes', from: 'count' },
          { label: 'Healthy', from: 'healthy' },
        ],
        probe: true,
        probeLabel: 'Probe origin',
      }}
    />
  );
}

export default NetworkRoutesConsole;
