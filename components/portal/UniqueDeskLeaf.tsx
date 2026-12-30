'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { BoundDeskLeaf } from '@/components/portal/BoundDeskLeaf';
import { CatalogDesk } from '@/components/portal/CatalogDesk';
import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';
import {
  CATALOG_GROUPS,
  catalogServiceById,
  catalogServicesFor,
  type CatalogGroupId,
  type CatalogService,
} from '@/lib/portal/service-catalog';
import { deskContract } from '@/lib/portal/desk-contract';
import { deskComms } from '@/lib/portal/desk-comms';

function resolveDesk(deskId: string): CatalogService | null {
  const direct = catalogServiceById(deskId);
  if (direct) return direct;
  if (!CATALOG_GROUPS.some((group) => group.id === deskId)) return null;
  const services = catalogServicesFor(deskId as CatalogGroupId);
  return services.find((service) => service.href === `/portal/hub/${deskId}`) || services[0] || null;
}

export function UniqueDeskLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  const service = resolveDesk(deskId);
  const contract = service ? deskContract(service) : null;
  const plan = service ? deskComms(service) : null;
  if (!service || !contract || !plan) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (plan.mode === 'catalog' || service.inventoryKind) {
    return <CatalogDesk id={service.id} leaf={leaf} />;
  }
  if (plan.mode === 'dedicated') {
    return <DedicatedDeskLeaf deskId={service.id} leaf={leaf} />;
  }
  return <BoundDeskLeaf deskId={service.id} leaf={leaf} />;
}
