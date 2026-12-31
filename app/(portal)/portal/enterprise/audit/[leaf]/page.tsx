import { EntAuditConsole } from '@/components/portal/desks/ent-auditConsole';

export default function EnterpriseAuditLeafPage({ params }: { params: { leaf: string } }) {
  return <EntAuditConsole leaf={params.leaf} />;
}
