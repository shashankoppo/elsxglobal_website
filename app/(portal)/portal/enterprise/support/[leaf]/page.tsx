import { EntSupportConsole } from '@/components/portal/desks/ent-supportConsole';

export default function EnterpriseSupportLeafPage({ params }: { params: { leaf: string } }) {
  return <EntSupportConsole leaf={params.leaf} />;
}
