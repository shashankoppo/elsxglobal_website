'use client';

import { useSearchParams } from 'next/navigation';
import { DashboardsConsole } from '@/components/portal/desks/dashboardsConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function ObservabilityDashboardsPage() {
  const tab = useSearchParams().get('tab') || 'overview';
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="dashboards" leaf={tab} />
      <DashboardsConsole leaf={tab} />
    </div>
  );
}
