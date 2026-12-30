'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function DexConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'dex',
        title: 'Digital experience',
        href: '/portal/desk/dex',
        honesty: 'Device and path tests are stored on this account. Last-test values stay empty until a real HTTP, DNS, or path probe runs. Path tests are an HTTP GET from this deployment. This desk does not operate Tor.',
        provider: 'DEX test store',
        createLabel: 'Save experience test',
        emptyTitle: 'No experience tests',
        emptyHint: 'Save a target and test kind, then run a probe.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'policies', label: 'Policies' },
          { id: 'logs', label: 'Logs' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'target', label: 'Target', placeholder: 'https://example.com' },
          { key: 'testKind', label: 'Test', type: 'select', options: ['http', 'dns', 'path'] },
        ],
        meters: [
          { label: 'Tests', from: 'count' },
          { label: 'Healthy', from: 'healthy' },
        ],
        probe: true,
        probeLabel: 'Run test',
      }}
    />
  );
}

export default DexConsole;
