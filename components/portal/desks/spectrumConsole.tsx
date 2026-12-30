'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function SpectrumConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'spectrum',
        title: 'Spectrum',
        href: '/portal/desk/spectrum',
        honesty: 'TCP or UDP application records store port and origin on this account. Health is a TCP connect to the origin port from this deployment. This is not a TCP proxy fleet.',
        provider: 'Spectrum record store',
        createLabel: 'Save Spectrum app',
        emptyTitle: 'No Spectrum apps',
        emptyHint: 'Save protocol, port, and origin, then probe the origin port.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'routes', label: 'Routes' },
          { id: 'health', label: 'Health' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'protocol', label: 'Protocol', type: 'select', options: ['tcp', 'udp'] },
          { key: 'port', label: 'Port', type: 'number', placeholder: '443' },
          { key: 'origin', label: 'Origin', placeholder: 'origin.example.com:443' },
        ],
        meters: [
          { label: 'Apps', from: 'count' },
          { label: 'Healthy', from: 'healthy' },
        ],
        probe: true,
        probeLabel: 'Probe origin port',
      }}
    />
  );
}

export default SpectrumConsole;
