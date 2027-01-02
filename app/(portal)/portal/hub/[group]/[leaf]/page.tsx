import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';
import { CATALOG_GROUPS, catalogServicesFor, type CatalogGroupId } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';

export default function HubLeafPage({ params }: { params: { group: string; leaf: string } }) {
  const overview = catalogServicesFor(params.group as CatalogGroupId).find(
    (service) => service.href === `/portal/hub/${params.group}`,
  );
  if (overview) {
    return <UniqueDeskLeaf deskId={overview.id} leaf={params.leaf} />;
  }

  const group = CATALOG_GROUPS.find((item) => item.id === params.group);
  const services = catalogServicesFor(params.group as CatalogGroupId);
  return (
    <div className="space-y-4">
      <ConsolePageHeader
        title={group ? `${group.label} · ${params.leaf}` : 'Unknown portal section'}
        description="This section has no overview desk. Open the matching product leaf below."
      />
      <div className="grid gap-3 md:grid-cols-2">
        {services.map((service) => {
          const leaf = leavesForService(service).find((item) => item.id === params.leaf);
          return (
            <div key={service.id} className="rounded border border-hairline p-3 space-y-2">
              <Link href={leaf?.href || service.href} className="text-sm font-medium hover:underline">
                {service.label}
                {leaf ? ` · ${leaf.label}` : ''}
              </Link>
              <p className="text-xs text-text-muted-v4">{service.summary}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
