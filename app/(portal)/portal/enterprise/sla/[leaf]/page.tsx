import { EntSlaConsole } from '@/components/portal/desks/ent-slaConsole';

export default function EnterpriseSlaLeafPage({ params }: { params: { leaf: string } }) {
  return <EntSlaConsole leaf={params.leaf} />;
}
