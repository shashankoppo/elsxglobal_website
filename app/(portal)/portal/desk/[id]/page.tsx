import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function CatalogDeskPage({ params }: { params: { id: string } }) {
  return <UniqueDeskLeaf deskId={params.id} leaf="overview" />;
}
