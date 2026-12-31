'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { catalogServiceById } from '@/lib/portal/service-catalog';
import { deskContract } from '@/lib/portal/desk-contract';
import { WorkersLeaves } from '@/components/portal/leaves/WorkersLeaves';
import { PagesLeaves } from '@/components/portal/leaves/PagesLeaves';
import { QueuesLeaves } from '@/components/portal/leaves/QueuesLeaves';
import { ContainersLeaves } from '@/components/portal/leaves/ContainersLeaves';
import { StorageLeaves } from '@/components/portal/leaves/StorageLeaves';
import { KvLeaves } from '@/components/portal/leaves/KvLeaves';
import { DnsLeaves } from '@/components/portal/leaves/DnsLeaves';
import { TunnelsLeaves } from '@/components/portal/leaves/TunnelsLeaves';
import { CdnLeaves } from '@/components/portal/leaves/CdnLeaves';
import { WafLeaves } from '@/components/portal/leaves/WafLeaves';
import { DatabaseLeaves } from '@/components/portal/leaves/DatabaseLeaves';
import { AiLeaves } from '@/components/portal/leaves/AiLeaves';
import { DomainsLeaves } from '@/components/portal/leaves/AccountLeaves';

export function DedicatedProductLeaf({ deskId, leaf }: { deskId: string; leaf: string }) {
  const service = catalogServiceById(deskId);
  const contract = service ? deskContract(service) : null;
  if (!service || !contract) {
    return <ConsoleEmpty title="Unknown desk" hint="That catalog page is not on this portal." />;
  }
  if (!contract.leaves.some((item) => item.id === leaf) && leaf !== 'overview' && !(deskId === 'domain-list' && leaf === 'records')) {
    return (
      <ConsoleEmpty
        title="Unknown leaf"
        hint={`That sub-page is not on ${contract.label}. Use the desk tabs to open a listed leaf.`}
      />
    );
  }

  if (deskId === 'workers') return <WorkersLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'pages') return <PagesLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'queues') return <QueuesLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'containers') return <ContainersLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'object-storage') return <StorageLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'kv') return <KvLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'dns') return <DnsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'tunnels') return <TunnelsLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'cache') return <CdnLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'waf') return <WafLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'managed-sql') return <DatabaseLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'ai-gateway') return <AiLeaves contract={contract} leaf={leaf} />;
  if (deskId === 'domain-list') return <DomainsLeaves contract={contract} leaf={leaf} />;

  return <ConsoleEmpty title="Desk leaf is not bound" hint="That dedicated desk does not have a product editor on this leaf." />;
}
