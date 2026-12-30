import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';
import { ENTERPRISE_DESKS } from '@/lib/portal/enterprise';

const SLUG_KIND: Record<string, (typeof ENTERPRISE_DESKS)[number]['kind']> = {
  'zero-trust': 'zt',
  rules: 'rules',
  networking: 'network',
  sla: 'sla',
  audit: 'audit',
  support: 'support',
  configurations: 'config',
};

export default function EnterpriseLeafPage({ params }: { params: { desk: string; leaf: string } }) {
  const kind = SLUG_KIND[params.desk];
  if (!kind) return <p className="text-sm">Unknown enterprise desk.</p>;
  return <EnterpriseDesk kind={kind} leaf={params.leaf} />;
}
