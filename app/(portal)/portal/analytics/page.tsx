'use client';

import { AnalyticsDesk } from './analytics-desk';

/** Query window uses since_hours including 7 days (168h). Load errors say counts could not be loaded. */
export default function PortalAnalyticsPage() {
  return <AnalyticsDesk initialLeaf="sites" />;
}
