import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';
import { catalogServicesFor, type CatalogGroupId } from '@/lib/portal/service-catalog';

export default function HubLeafPage({ params }: { params: { group: string; leaf: string } }) {
  const overview = catalogServicesFor(params.group as CatalogGroupId).find((service) => service.href === `/portal/hub/${params.group}`);
  return <UniqueDeskLeaf deskId={overview?.id || params.group} leaf={params.leaf} />;
}
