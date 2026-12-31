'use client';

import { TunnelsLeaves } from '@/components/portal/leaves/TunnelsLeaves';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { deskContract } from '@/lib/portal/desk-contract';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';

export function TunnelsDeskLeaf({ leaf }: { leaf: string }) {
  const service = catalogServiceById('tunnels');
  const contract = service ? deskContract(service) : null;
  if (!contract) {
    return <ConsoleEmpty title="Tunnels desk unavailable" hint="The tunnels catalog entry is missing on this portal." />;
  }
  const resolved = leaf === 'routes' ? 'hostnames' : leaf;
  if (!contract.leaves.some((item) => item.id === resolved) && resolved !== 'overview') {
    return <ConsoleEmpty title="Unknown leaf" hint="That sub-page is not on the tunnels desk." />;
  }
  return <TunnelsLeaves contract={contract} leaf={resolved} />;
}
