'use client';

import { catalogServiceById } from '@/lib/portal/service-catalog';
import { deskContract } from '@/lib/portal/desk-contract';
import { DnsLeaves } from '@/components/portal/leaves/DnsLeaves';
import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function DnsLeafPage({ params }: { params: { leaf: string } }) {
  const service = catalogServiceById('dns');
  const contract = service ? deskContract(service) : null;
  if (!contract) return <ConsoleEmpty title="DNS desk missing" hint="The DNS catalog entry is not on this portal." />;
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="dns" leaf={params.leaf} />
      <DnsLeaves contract={contract} leaf={params.leaf} />
    </div>
  );
}
