'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function BrowserIsolationConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'browser-isolation',
        title: 'Browser isolation',
        href: '/portal/desk/browser-isolation',
        honesty:
          'Isolation policies are stored on this account. Isolate fleets are not attached. Session launch is unavailable. Isolated session counts stay Unavailable.',
        provider: 'Isolation policy store',
        createLabel: 'Save isolation policy',
        emptyTitle: 'No isolation policies',
        emptyHint: 'Save a policy and match. Isolate fleets are not attached, so sessions cannot be launched here.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'policies', label: 'Policies' },
          { id: 'logs', label: 'Logs' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'policy', label: 'Policy', placeholder: 'default' },
          { key: 'match', label: 'Match', placeholder: 'untrusted.example' },
          { key: 'isolationStatus', label: 'Status', type: 'select', options: ['recorded', 'disabled'] },
        ],
        meters: [
          { label: 'Policies', from: 'count' },
          { label: 'Isolated sessions', from: 'unavailable' },
        ],
        unavailable: [
          'Isolate fleet launch is unavailable on this deployment.',
          'Isolated session counts stay Unavailable.',
        ],
      }}
    />
  );
}

export default BrowserIsolationConsole;
