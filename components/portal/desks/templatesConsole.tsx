'use client';

import { CatalogRecordDesk } from '@/components/portal/desks/catalogRecordDesk';
import { metaText } from '@/lib/portal/desks/ai-storage-http';

export function TemplatesConsole({ leaf }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      config={{
        kind: 'templates',
        honesty: 'Worker, page, and policy templates persist on this account. Saving a template does not deploy a script. Empty stays empty.',
        provider: 'Template store',
        providerDetail: 'Bodies stay catalog text. Deploy and publish stay on the owning product desks.',
        resourceNoun: 'template',
        createTitle: 'Save template',
        emptyTitle: 'No templates',
        emptyHint: 'Save a name, kind, and body. Empty stays empty until a write succeeds.',
        recordsTitle: 'Template body',
        recordsHint: 'Edit kind and body on this leaf. Deploy stays unavailable here.',
        settingsTitle: 'Template settings',
        settingsHint: 'Kind is worker, page, or policy.',
        eventsTitle: 'Template events',
        eventsHint: 'Empty stays empty until this desk writes a change.',
        columns: [
          { key: 'kind', label: 'Kind' },
          { key: 'updatedNote', label: 'Updated' },
        ],
        createFields: [
          { key: 'kind', label: 'Kind', type: 'select', options: ['worker', 'page', 'policy'] },
          { key: 'body', label: 'Body', type: 'textarea' },
        ],
        recordFields: [
          { key: 'kind', label: 'Kind', type: 'select', options: ['worker', 'page', 'policy'] },
          { key: 'body', label: 'Body', type: 'textarea' },
        ],
        settingsFields: [
          { key: 'kind', label: 'Kind', type: 'select', options: ['worker', 'page', 'policy'] },
          { key: 'updatedNote', label: 'Updated note' },
        ],
        preview: (row) => (
          <pre className="max-h-32 overflow-auto rounded border border-hairline p-2 text-xs whitespace-pre-wrap">
            {metaText(row.metadata, 'body', 'No body stored yet.')}
          </pre>
        ),
      }}
    />
  );
}

export default TemplatesConsole;
