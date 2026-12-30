import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function OpensourceLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="oss-stack" leaf={params.leaf} />;
}
