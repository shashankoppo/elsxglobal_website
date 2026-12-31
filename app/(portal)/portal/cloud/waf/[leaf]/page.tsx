import { WafDeskLeaf } from '@/components/portal/leaves/WafDeskLeaf';

export default function WafLeafPage({ params }: { params: { leaf: string } }) {
  return <WafDeskLeaf leaf={params.leaf} />;
}
