import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function PagesLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="pages" leaf={params.leaf} />;
}
