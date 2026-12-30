import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';

export default function AiLeafPage({ params }: { params: { leaf: string } }) {
  return <DedicatedDeskLeaf deskId="ai-gateway" leaf={params.leaf} />;
}
