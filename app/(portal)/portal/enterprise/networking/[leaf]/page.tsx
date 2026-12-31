import { EntNetworkConsole } from '@/components/portal/desks/ent-networkConsole';

export default function EnterpriseNetworkingLeafPage({ params }: { params: { leaf: string } }) {
  return <EntNetworkConsole leaf={params.leaf} />;
}
