import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';

export default function EnterpriseConfigurationsLeafPage({ params }: { params: { leaf: string } }) {
  return <EnterpriseDesk kind="config" leaf={params.leaf} />;
}
