import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function DnsLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="dns" leaf={params.leaf} />;
}
