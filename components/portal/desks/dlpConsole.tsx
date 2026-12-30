'use client';

import { CatalogRecordDesk } from '@/components/zerotrust/catalogRecordDesk';

export function DlpConsole({ leaf = 'overview' }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      spec={{
        kind: 'dlp',
        title: 'Data loss prevention',
        href: '/portal/desk/dlp',
        honesty:
          'DLP profiles are stored on this account. Scan reads stored text and files this account already has and records matches from that scan. Match counts stay Unavailable until a scan writes them. Inline traffic DLP is not attached.',
        provider: 'DLP profile store',
        createLabel: 'Save DLP profile',
        emptyTitle: 'No DLP profiles',
        emptyHint: 'Save a profile and match (pii, email, phone, card, or a literal string), then scan stored text.',
        leaves: [
          { id: 'overview', label: 'Overview' },
          { id: 'policies', label: 'Policies' },
          { id: 'logs', label: 'Logs' },
          { id: 'settings', label: 'Settings' },
        ],
        fields: [
          { key: 'profile', label: 'Profile', placeholder: 'pii' },
          { key: 'match', label: 'Match', placeholder: 'email' },
          { key: 'actionNote', label: 'Action', type: 'select', options: ['record'] },
        ],
        meters: [
          { label: 'Profiles', from: 'count' },
          { label: 'Matches', from: 'stored', key: 'matchCount' },
        ],
        scan: true,
        scanLabel: 'Scan stored text',
        unavailable: ['Inline request DLP and a scanner fleet are not attached. Matches come from a local scan of stored account text.'],
      }}
    />
  );
}

export default DlpConsole;
