import { AccessSettingsConsole } from '@/components/portal/desks/access-settingsConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function AccessLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="access-settings" leaf={params.leaf} />
      <AccessSettingsConsole leaf={params.leaf} />
    </div>
  );
}
