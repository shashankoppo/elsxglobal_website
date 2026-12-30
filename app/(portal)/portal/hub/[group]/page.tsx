import Link from 'next/link';
import { ConsolePageHeader } from '@/components/console/ConsolePageHeader';
import { CATALOG_GROUPS, catalogServicesFor, type CatalogGroupId } from '@/lib/portal/service-catalog';
import { leavesForService } from '@/lib/portal/catalog-leaves';

export default function CatalogHubPage({ params }: { params: { group: string } }) {
  const group = CATALOG_GROUPS.find((item) => item.id === params.group);
  if (!group) {
    return <p className="text-sm">Unknown portal section.</p>;
  }
  const services = catalogServicesFor(group.id as CatalogGroupId);
  return (
    <div className="space-y-4">
      <ConsolePageHeader title={group.label} description="Every desk in this section, including nested leaf pages, forms, and workflows." />
      <div className="grid gap-3 md:grid-cols-2">
        {services.map((service) => (
          <div key={service.id} className="rounded border border-hairline p-3 space-y-2">
            <Link href={service.href} className="text-sm font-medium hover:underline">
              {service.label}
            </Link>
            <p className="text-xs text-text-muted-v4">{service.summary}</p>
            <div className="flex flex-wrap gap-1">
              {leavesForService(service).map((leaf) => (
                <Link key={leaf.href} href={leaf.href} className="text-[11px] text-signal hover:underline">
                  {leaf.label}
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
