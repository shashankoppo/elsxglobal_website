'use client';

import { CatalogRecordDesk } from '@/components/portal/desks/catalogRecordDesk';
import { metaText } from '@/lib/portal/desks/ai-storage-http';

export function LogExportConsole({ leaf }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      config={{
        kind: 'log-export',
        honesty: 'Export destinations persist on this account. Delivery status stays as a stored note until a writer records it. Empty stays empty.',
        provider: 'Log export destinations',
        providerDetail: 'This desk stores destination URLs and dataset names. It does not claim a live shipper is attached.',
        resourceNoun: 'export destination',
        createTitle: 'Record log export',
        emptyTitle: 'No export destinations',
        emptyHint: 'Save a destination URL and dataset. Empty stays empty until a write succeeds.',
        recordsTitle: 'Export target',
        recordsHint: 'Destination and dataset stay on this record. A shipper run is unavailable on this leaf.',
        settingsTitle: 'Export settings',
        settingsHint: 'Status is a stored note: recorded or paused.',
        eventsTitle: 'Export events',
        eventsHint: 'Empty stays empty until this desk writes a change.',
        columns: [
          { key: 'destination', label: 'Destination' },
          { key: 'dataset', label: 'Dataset' },
          { key: 'exportStatus', label: 'Status' },
        ],
        createFields: [
          { key: 'destination', label: 'Destination', type: 'url', placeholder: 'https://example.com/logs' },
          { key: 'dataset', label: 'Dataset' },
          { key: 'exportStatus', label: 'Status', type: 'select', options: ['recorded', 'paused'] },
        ],
        recordFields: [
          { key: 'destination', label: 'Destination', type: 'url' },
          { key: 'dataset', label: 'Dataset' },
        ],
        settingsFields: [{ key: 'exportStatus', label: 'Status', type: 'select', options: ['recorded', 'paused'] }],
        preview: (row) => (
          <p className="text-xs text-text-muted-v4">
            {metaText(row.metadata, 'destination', 'No destination')} · {metaText(row.metadata, 'exportStatus', 'recorded')}
          </p>
        ),
      }}
    />
  );
}

export default LogExportConsole;
