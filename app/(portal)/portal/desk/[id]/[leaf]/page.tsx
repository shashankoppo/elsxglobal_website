import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function CatalogDeskLeafPage({ params }: { params: { id: string; leaf: string } }) {
  return <UniqueDeskLeaf deskId={params.id} leaf={params.leaf} />;
}
