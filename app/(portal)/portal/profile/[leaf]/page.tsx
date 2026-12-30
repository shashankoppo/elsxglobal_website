import { redirect } from 'next/navigation';
import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function ProfileLeafPage({ params }: { params: { leaf: string } }) {
  if (params.leaf === 'api-tokens') {
    redirect('/portal/account/api-tokens');
  }
  return <UniqueDeskLeaf deskId="profile" leaf={params.leaf} />;
}
