'use client';

import { useSearchParams } from 'next/navigation';
import { TracesConsole } from '@/components/portal/desks/tracesConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function ObservabilityTracesPage() {
  const tab = useSearchParams().get('tab') || 'overview';
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="traces" leaf={tab} />
      <TracesConsole leaf={tab} />
    </div>
  );
}
