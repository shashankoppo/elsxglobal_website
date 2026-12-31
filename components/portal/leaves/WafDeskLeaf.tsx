'use client';

import { ConsoleEmpty } from '@/components/console/ConsoleKit';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';
import { WafLeaves } from '@/components/portal/leaves/WafLeaves';
import { deskContractById } from '@/lib/portal/desk-contract';

export function WafDeskLeaf({ leaf }: { leaf: string }) {
  const contract = deskContractById('waf');
  if (!contract) {
    return <ConsoleEmpty title="Unknown desk" hint="The WAF desk is not on this portal." />;
  }
  if (!contract.leaves.some((item) => item.id === leaf) && leaf !== 'overview') {
    return (
      <ConsoleEmpty
        title="Unknown leaf"
        hint="That WAF sub-page is not on this desk. Use the desk tabs to open Overview, Rules, Events, or Settings."
      />
    );
  }
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="waf" leaf={leaf} />
      <WafLeaves contract={contract} leaf={leaf} />
    </div>
  );
}
