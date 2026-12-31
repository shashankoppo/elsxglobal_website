'use client';

import { CatalogRecordDesk } from '@/components/portal/desks/catalogRecordDesk';
import { metaText } from '@/lib/portal/desks/ai-storage-http';

export function SharedRulesConsole({ leaf }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      config={{
        kind: 'shared-rules',
        honesty: 'Rulesets persist on this account. Attachment counts stay as stored notes. Live match counts stay unpublished. Empty stays empty.',
        provider: 'Shared ruleset store',
        providerDetail: 'Rules are stored text. This desk does not attach a live inspection runtime.',
        resourceNoun: 'ruleset',
        createTitle: 'Record ruleset',
        emptyTitle: 'No shared rulesets',
        emptyHint: 'Save a name and rules body. Empty stays empty until a write succeeds.',
        recordsTitle: 'Ruleset body',
        recordsHint: 'Edit the stored rules text on this leaf.',
        settingsTitle: 'Ruleset settings',
        settingsHint: 'Attached note is a stored label. It is not a live attach count.',
        eventsTitle: 'Ruleset events',
        eventsHint: 'Empty stays empty until this desk writes a change.',
        columns: [
          { key: 'attached', label: 'Attached' },
          { key: 'updatedNote', label: 'Updated' },
        ],
        createFields: [
          { key: 'rules', label: 'Rules', type: 'textarea' },
          { key: 'attached', label: 'Attached note' },
        ],
        recordFields: [{ key: 'rules', label: 'Rules', type: 'textarea' }],
        settingsFields: [
          { key: 'attached', label: 'Attached note' },
          { key: 'updatedNote', label: 'Updated note' },
        ],
        preview: (row) => (
          <pre className="max-h-32 overflow-auto rounded border border-hairline p-2 text-xs whitespace-pre-wrap">
            {metaText(row.metadata, 'rules', 'No rules stored yet.')}
          </pre>
        ),
      }}
    />
  );
}

export default SharedRulesConsole;
