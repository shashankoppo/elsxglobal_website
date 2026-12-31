import { MembersConsole } from '@/components/portal/desks/membersConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function OrganizationPage() {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="members" leaf="overview" />
      <MembersConsole leaf="overview" />
    </div>
  );
}
