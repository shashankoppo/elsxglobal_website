import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function WafLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="waf" leaf={params.leaf} />;
}
