import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function QueuesLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="queues" leaf={params.leaf} />;
}
