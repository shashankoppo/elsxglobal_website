import { AccessSettingsConsole } from '@/components/portal/desks/access-settingsConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function AccessPage() {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="access-settings" leaf="overview" />
      <AccessSettingsConsole leaf="overview" />
    </div>
  );
}
