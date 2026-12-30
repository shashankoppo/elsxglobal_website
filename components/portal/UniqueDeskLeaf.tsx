'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { BoundDeskLeaf } from '@/components/portal/BoundDeskLeaf';
import { CatalogDesk } from '@/components/portal/CatalogDesk';
import { DedicatedDeskLeaf } from '@/components/portal/DedicatedDeskLeaf';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { deskContract } from '@/lib/portal/desk-contract';
import { deskComms } from '@/lib/portal/desk-comms';

export function UniqueDeskLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  const service = catalogServiceById(deskId);
  const contract = service ? deskContract(service) : null;
  const plan = service ? deskComms(service) : null;
  if (!service || !contract || !plan) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (plan.mode === 'catalog') {
    return <CatalogDesk id={deskId} leaf={leaf} />;
  }
  if (plan.mode === 'dedicated') {
    return <DedicatedDeskLeaf deskId={deskId} leaf={leaf} />;
  }
  return <BoundDeskLeaf deskId={deskId} leaf={leaf} />;
}
