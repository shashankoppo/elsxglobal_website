import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';

export default function EnterpriseRulesLeafPage({ params }: { params: { leaf: string } }) {
  return <EnterpriseDesk kind="rules" leaf={params.leaf} />;
}
