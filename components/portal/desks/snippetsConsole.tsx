'use client';

import { CatalogRecordDesk } from '@/components/portal/desks/catalogRecordDesk';
import { metaText } from '@/lib/portal/desks/ai-storage-http';

function lineCount(value: string): string {
  const lines = value.split(/\r?\n/).filter((line) => line.trim());
  return String(lines.length);
}

export function SnippetsConsole({ leaf }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      config={{
        kind: 'snippets',
        honesty: 'Snippet language and body persist on this account. This desk stores text. It does not compile or inject snippets into live requests. Empty stays empty.',
        provider: 'Snippet store',
        providerDetail: 'Bodies are stored as catalog records. Request-time injection is not attached to this desk.',
        resourceNoun: 'snippet',
        createTitle: 'Save snippet',
        emptyTitle: 'No snippets',
        emptyHint: 'Save a name, language, and body. Empty stays empty until a write succeeds.',
        recordsTitle: 'Snippet body',
        recordsHint: 'Edit language and body on this leaf. Saving writes the catalog record.',
        settingsTitle: 'Snippet settings',
        settingsHint: 'Language and the updated note stay on this record.',
        eventsTitle: 'Snippet events',
        eventsHint: 'Empty stays empty until this desk writes a change.',
        columns: [
          { key: 'language', label: 'Language' },
          { key: 'updatedNote', label: 'Updated' },
        ],
        createFields: [
          { key: 'language', label: 'Language', type: 'select', options: ['js', 'json', 'text'] },
          { key: 'body', label: 'Body', type: 'textarea' },
        ],
        recordFields: [
          { key: 'language', label: 'Language', type: 'select', options: ['js', 'json', 'text'] },
          { key: 'body', label: 'Body', type: 'textarea' },
        ],
        settingsFields: [
          { key: 'language', label: 'Language', type: 'select', options: ['js', 'json', 'text'] },
          { key: 'updatedNote', label: 'Updated note' },
        ],
        extraCreateMeta: (values) => ({ updatedNote: values.updatedNote || `lines:${lineCount(values.body || '')}` }),
        afterRecordSave: (values) => ({ updatedNote: `lines:${lineCount(values.body || '')}` }),
        preview: (row) => (
          <p className="text-xs text-text-muted-v4">
            {metaText(row.metadata, 'language', 'text')} · {lineCount(metaText(row.metadata, 'body'))} stored line(s)
          </p>
        ),
      }}
    />
  );
}

export default SnippetsConsole;
