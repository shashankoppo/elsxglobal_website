import { CdnDeskLeaf } from '../cdn-desk-leaf';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function CdnLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="cache" leaf={params.leaf} />
      <CdnDeskLeaf leaf={params.leaf} />
    </div>
  );
}
