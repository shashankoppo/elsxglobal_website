import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';

export default function EnterpriseAuditLeafPage({ params }: { params: { leaf: string } }) {
  return <EnterpriseDesk kind="audit" leaf={params.leaf} />;
}
