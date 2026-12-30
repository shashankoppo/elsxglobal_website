import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function ContainersLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="containers" leaf={params.leaf} />;
}
