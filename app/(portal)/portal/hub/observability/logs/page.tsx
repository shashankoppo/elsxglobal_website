'use client';

import { useSearchParams } from 'next/navigation';
import { LogsConsole } from '@/components/portal/desks/logsConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function ObservabilityLogsPage() {
  const tab = useSearchParams().get('tab') || 'overview';
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="logs" leaf={tab} />
      <LogsConsole leaf={tab} />
    </div>
  );
}
