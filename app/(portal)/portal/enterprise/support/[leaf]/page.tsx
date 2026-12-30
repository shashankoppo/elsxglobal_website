import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';

export default function EnterpriseSupportLeafPage({ params }: { params: { leaf: string } }) {
  return <EnterpriseDesk kind="support" leaf={params.leaf} />;
}
