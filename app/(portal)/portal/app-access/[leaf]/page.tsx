import { ZeroTrustDeskLeaf } from '@/components/zerotrust/ZeroTrustDeskLeaf';

export default function AppAccessLeafPage({ params }: { params: { leaf: string } }) {
  return <ZeroTrustDeskLeaf deskId="access" leaf={params.leaf} />;
}
