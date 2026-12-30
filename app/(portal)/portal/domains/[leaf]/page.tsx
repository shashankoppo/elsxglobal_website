import { redirect } from 'next/navigation';
import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function DomainLeafPage({ params }: { params: { leaf: string } }) {
  if (params.leaf === 'zone') redirect('/portal/domains');
  return <UniqueDeskLeaf deskId="domain-list" leaf={params.leaf} />;
}
