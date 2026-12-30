import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';

export default function EnterpriseNetworkingLeafPage({ params }: { params: { leaf: string } }) {
  return <EnterpriseDesk kind="network" leaf={params.leaf} />;
}
