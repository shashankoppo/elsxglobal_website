import { EntRulesConsole } from '@/components/portal/desks/ent-rulesConsole';

export default function EnterpriseRulesLeafPage({ params }: { params: { leaf: string } }) {
  return <EntRulesConsole leaf={params.leaf} />;
}
