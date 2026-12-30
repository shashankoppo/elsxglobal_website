import { ZeroTrustDeskLeaf } from '@/components/zerotrust/ZeroTrustDeskLeaf';

export default function ZeroTrustLeafPage({ params }: { params: { leaf: string } }) {
  return <ZeroTrustDeskLeaf deskId="zt-overview" leaf={params.leaf} />;
}
