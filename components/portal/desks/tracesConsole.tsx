'use client';

import { CatalogObsConsole } from '@/components/portal/desks/logsConsole';

export function TracesConsole({ leaf = 'overview' }: { leaf?: string }) {
  return <CatalogObsConsole kind="traces" leaf={leaf} />;
}

export default TracesConsole;
