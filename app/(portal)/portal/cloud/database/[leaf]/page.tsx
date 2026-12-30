import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function DatabaseLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="managed-sql" leaf={params.leaf} />;
}
