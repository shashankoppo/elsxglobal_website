'use client';

import { CatalogObsConsole } from '@/components/portal/desks/logsConsole';

export function DashboardsConsole({ leaf = 'overview' }: { leaf?: string }) {
  return <CatalogObsConsole kind="dashboards" leaf={leaf} />;
}

export default DashboardsConsole;
