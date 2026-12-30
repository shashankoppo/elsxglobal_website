import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function AnalyticsLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="analytics" leaf={params.leaf} />;
}
