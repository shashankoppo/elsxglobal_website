import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';

export default function EnterpriseSlaLeafPage({ params }: { params: { leaf: string } }) {
  return <EnterpriseDesk kind="sla" leaf={params.leaf} />;
}
