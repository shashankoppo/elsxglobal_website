'use client';

import { CatalogRecordDesk } from '@/components/portal/desks/catalogRecordDesk';
import { metaText } from '@/lib/portal/desks/ai-storage-http';

export function PreferencesConsole({ leaf }: { leaf?: string }) {
  return (
    <CatalogRecordDesk
      leaf={leaf}
      config={{
        kind: 'preferences',
        honesty: 'Theme, locale, and timezone persist on this account. Saving preferences does not change other desks by itself. Empty stays empty.',
        provider: 'Account preferences',
        providerDetail: 'Preference sets are catalog records on this account.',
        resourceNoun: 'preference set',
        createTitle: 'Save preferences',
        emptyTitle: 'No preference sets',
        emptyHint: 'Save a name, theme, locale, and timezone. Empty stays empty until a write succeeds.',
        recordsTitle: 'Preference values',
        recordsHint: 'Theme, locale, and timezone stay on this set.',
        settingsTitle: 'Preference settings',
        settingsHint: 'Timezone is stored as text such as Asia/Kolkata.',
        eventsTitle: 'Preference events',
        eventsHint: 'Empty stays empty until this desk writes a change.',
        columns: [
          { key: 'theme', label: 'Theme' },
          { key: 'locale', label: 'Locale' },
          { key: 'timezone', label: 'Timezone' },
        ],
        createFields: [
          { key: 'theme', label: 'Theme', type: 'select', options: ['system', 'light', 'dark'] },
          { key: 'locale', label: 'Locale', placeholder: 'en-IN' },
          { key: 'timezone', label: 'Timezone', placeholder: 'Asia/Kolkata' },
        ],
        recordFields: [
          { key: 'theme', label: 'Theme', type: 'select', options: ['system', 'light', 'dark'] },
          { key: 'locale', label: 'Locale' },
          { key: 'timezone', label: 'Timezone' },
        ],
        settingsFields: [{ key: 'timezone', label: 'Timezone' }],
        preview: (row) => (
          <p className="text-xs text-text-muted-v4">
            {metaText(row.metadata, 'theme', 'system')} · {metaText(row.metadata, 'locale', 'en-IN')} ·{' '}
            {metaText(row.metadata, 'timezone', 'Asia/Kolkata')}
          </p>
        ),
      }}
    />
  );
}

export default PreferencesConsole;
