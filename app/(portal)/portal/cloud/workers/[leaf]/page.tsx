import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function WorkersLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="workers" leaf={params.leaf} />;
}
