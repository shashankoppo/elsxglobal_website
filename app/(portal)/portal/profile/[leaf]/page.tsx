import { redirect } from 'next/navigation';
import { ProfileConsole } from '@/components/portal/desks/profileConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function ProfileLeafPage({ params }: { params: { leaf: string } }) {
  if (params.leaf === 'api-tokens') {
    redirect('/portal/account/api-tokens');
  }
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="profile" leaf={params.leaf} />
      <ProfileConsole leaf={params.leaf} />
    </div>
  );
}
