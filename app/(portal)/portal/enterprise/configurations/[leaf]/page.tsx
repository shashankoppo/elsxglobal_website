import { EntConfigConsole } from '@/components/portal/desks/ent-configConsole';

export default function EnterpriseConfigurationsLeafPage({ params }: { params: { leaf: string } }) {
  return <EntConfigConsole leaf={params.leaf} />;
}
