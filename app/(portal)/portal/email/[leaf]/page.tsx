import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function EmailLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="email-routing" leaf={params.leaf} />;
}
