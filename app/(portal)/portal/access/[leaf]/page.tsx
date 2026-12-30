import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function AccessLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="access-settings" leaf={params.leaf} />;
}
