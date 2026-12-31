'use client';

import { CatalogRecordDesk } from '@/components/portal/desks/catalogRecordDesk';
import { metaText } from '@/lib/portal/desks/ai-storage-http';

function countItems(value: string): string {
  return String(value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).length);
}

export function ListsConsole({ leaf }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      config={{
        kind: 'lists',
        honesty: 'Hostname, IP, or ASN lists persist on this account. Other desks may read these names. This desk stores items only. Empty stays empty.',
        provider: 'Reusable lists',
        providerDetail: 'Items stay as stored lines. Live enforcement counts are unpublished.',
        resourceNoun: 'list',
        createTitle: 'Record list',
        emptyTitle: 'No lists',
        emptyHint: 'Save a name, kind, and items. Empty stays empty until a write succeeds.',
        recordsTitle: 'List items',
        recordsHint: 'One item per line. Saving replaces the stored items for this list.',
        settingsTitle: 'List settings',
        settingsHint: 'Kind is hostname, IP, or ASN.',
        eventsTitle: 'List events',
        eventsHint: 'Empty stays empty until this desk writes a change.',
        columns: [
          { key: 'kind', label: 'Kind' },
          { key: 'itemCount', label: 'Items' },
        ],
        createFields: [
          { key: 'kind', label: 'Kind', type: 'select', options: ['hostname', 'ip', 'asn'] },
          { key: 'items', label: 'Items', type: 'textarea', placeholder: 'one per line' },
        ],
        recordFields: [{ key: 'items', label: 'Items', type: 'textarea', placeholder: 'one per line' }],
        settingsFields: [{ key: 'kind', label: 'Kind', type: 'select', options: ['hostname', 'ip', 'asn'] }],
        extraCreateMeta: (values) => ({ itemCount: countItems(values.items || '') }),
        afterRecordSave: (values) => ({ itemCount: countItems(values.items || '') }),
        preview: (row) => {
          const items = metaText(row.metadata, 'items')
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
          if (items.length === 0) return <p className="text-xs text-text-muted-v4">No items stored yet.</p>;
          return (
            <ul className="max-h-32 overflow-auto text-xs text-text-secondary-v4">
              {items.slice(0, 12).map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          );
        },
      }}
    />
  );
}

export default ListsConsole;
