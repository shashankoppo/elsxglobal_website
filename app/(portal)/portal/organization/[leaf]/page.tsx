import OrganizationPage from '../page';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function OrganizationLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="members" leaf={params.leaf} />
      <OrganizationPage />
    </div>
  );
}
