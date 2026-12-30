import { TunnelsDeskLeaf } from '../tunnels-desk-leaf';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function TunnelsLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="tunnels" leaf={params.leaf} />
      <TunnelsDeskLeaf leaf={params.leaf} />
    </div>
  );
}
