import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function StorageLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="object-storage" leaf={params.leaf} />;
}
