import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function KvLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="kv" leaf={params.leaf} />;
}
