import { EntAuditConsole } from '@/components/portal/desks/ent-auditConsole';
import { EntConfigConsole } from '@/components/portal/desks/ent-configConsole';
import { EntNetworkConsole } from '@/components/portal/desks/ent-networkConsole';
import { EntRulesConsole } from '@/components/portal/desks/ent-rulesConsole';
import { EntSlaConsole } from '@/components/portal/desks/ent-slaConsole';
import { EntSupportConsole } from '@/components/portal/desks/ent-supportConsole';
import { EntZtConsole } from '@/components/portal/desks/ent-ztConsole';

const DESKS = {
  'zero-trust': EntZtConsole,
  rules: EntRulesConsole,
  networking: EntNetworkConsole,
  sla: EntSlaConsole,
  audit: EntAuditConsole,
  support: EntSupportConsole,
  configurations: EntConfigConsole,
} as const;

export default function EnterpriseLeafPage({ params }: { params: { desk: string; leaf: string } }) {
  const Console = DESKS[params.desk as keyof typeof DESKS];
  if (!Console) return <p className="text-sm">Unknown enterprise desk.</p>;
  return <Console leaf={params.leaf} />;
}
