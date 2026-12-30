import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function OrganizationLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="members" leaf={params.leaf} />;
}
