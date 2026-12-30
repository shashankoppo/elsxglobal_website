import { CatalogDesk } from '@/components/portal/CatalogDesk';

export default function CatalogDeskLeafPage({ params }: { params: { id: string; leaf: string } }) {
  return <CatalogDesk id={params.id} leaf={params.leaf} />;
}
