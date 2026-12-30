'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function WanConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'wan',
        title: 'WAN',
        href: '/portal/desk/wan',
        honesty: 'Site, CIDR, and route records are saved on this account. Reachability is a DNS, HTTP, or TCP probe of the saved health target. This is not Direct Connect and not a VPC router.',
        provider: 'WAN record store',
        createLabel: 'Save WAN site',
        emptyTitle: 'No WAN sites',
        emptyHint: 'Save a site, CIDR, routes, and a public health target, then probe that target.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'routes', label: 'Routes' },
          { id: 'health', label: 'Health' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'site', label: 'Site', placeholder: 'office' },
          { key: 'cidr', label: 'CIDR', placeholder: '10.0.0.0/24' },
          { key: 'routes', label: 'Routes', placeholder: '10.0.1.0/24' },
          { key: 'healthTarget', label: 'Health target', placeholder: 'office.example.com' },
        ],
        meters: [
          { label: 'Sites', from: 'count' },
          { label: 'Healthy', from: 'healthy' },
        ],
        probe: true,
        probeLabel: 'Probe site',
      }}
    />
  );
}

export default WanConsole;
