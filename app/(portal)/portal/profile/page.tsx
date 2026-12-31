import { ProfileConsole } from '@/components/portal/desks/profileConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function ProfilePage() {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="profile" leaf="overview" />
      <ProfileConsole leaf="overview" />
    </div>
  );
}
