'use client';

import { CatalogRecordDesk } from '@/components/portal/desks/catalogRecordDesk';
import { metaText } from '@/lib/portal/desks/ai-storage-http';

function countEntries(value: string): string {
  return String(value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).length);
}

export function IpListsConsole({ leaf }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      config={{
        kind: 'ip-lists',
        honesty: 'IP allow and block lists persist on this account. This desk stores entries. Live packet matches stay unpublished. Empty stays empty.',
        provider: 'IP list store',
        providerDetail: 'Entries are catalog records. Enforcement hit counts stay unavailable.',
        resourceNoun: 'IP list',
        createTitle: 'Record IP list',
        emptyTitle: 'No IP lists',
        emptyHint: 'Save a name, allow or block mode, and one IP per line.',
        recordsTitle: 'IP entries',
        recordsHint: 'One address or CIDR per line. Saving replaces the stored entries.',
        settingsTitle: 'List settings',
        settingsHint: 'Mode is allow or block. Changing mode does not apply a live filter by itself.',
        eventsTitle: 'List events',
        eventsHint: 'Empty stays empty until this desk writes a change.',
        columns: [
          { key: 'listMode', label: 'Mode' },
          { key: 'updatedNote', label: 'Entries' },
        ],
        createFields: [
          { key: 'listMode', label: 'Mode', type: 'select', options: ['allow', 'block'] },
          { key: 'entries', label: 'Entries', type: 'textarea', placeholder: 'one IP per line' },
        ],
        recordFields: [{ key: 'entries', label: 'Entries', type: 'textarea', placeholder: 'one IP per line' }],
        settingsFields: [{ key: 'listMode', label: 'Mode', type: 'select', options: ['allow', 'block'] }],
        extraCreateMeta: (values) => ({ updatedNote: `${countEntries(values.entries || '')} entries` }),
        afterRecordSave: (values) => ({ updatedNote: `${countEntries(values.entries || '')} entries` }),
        preview: (row) => (
          <p className="text-xs text-text-muted-v4">
            {metaText(row.metadata, 'listMode', 'allow')} · {metaText(row.metadata, 'updatedNote', '0 entries')}
          </p>
        ),
      }}
    />
  );
}

export default IpListsConsole;
