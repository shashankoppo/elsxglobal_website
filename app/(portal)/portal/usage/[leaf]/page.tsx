import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function UsageLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="usage" leaf={params.leaf} />;
}
