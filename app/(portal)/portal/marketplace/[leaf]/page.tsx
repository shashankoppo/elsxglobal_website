import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function MarketplaceLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="integration-apps" leaf={params.leaf} />;
}
