'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function CasbConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'casb',
        title: 'CASB',
        href: '/portal/desk/casb',
        honesty:
          'CASB profiles are stored on this account. Scan reads stored text and files this account already has (catalog, KV, workers, pages, mailboxes, storage). Findings come from that local scan only. No third-party SaaS scanner fleet is attached.',
        provider: 'CASB profile store',
        createLabel: 'Save CASB profile',
        emptyTitle: 'No CASB profiles',
        emptyHint: 'Save an app and finding string, then scan stored account text.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'policies', label: 'Policies' },
          { id: 'logs', label: 'Logs' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'app', label: 'App', type: 'select', options: ['all', 'catalog', 'kv', 'workers', 'pages', 'mail', 'storage'] },
          { key: 'finding', label: 'Finding', placeholder: 'public share' },
          { key: 'severity', label: 'Severity', type: 'select', options: ['low', 'medium', 'high'] },
        ],
        meters: [
          { label: 'Profiles', from: 'count' },
          { label: 'Findings', from: 'stored', key: 'findingCount' },
        ],
        scan: true,
        scanLabel: 'Scan stored text',
        unavailable: ['A SaaS scanner fleet is not attached. Scan covers stored account text and files only.'],
      }}
    />
  );
}

export default CasbConsole;
