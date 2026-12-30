import { EnterpriseDesk } from '@/components/portal/EnterpriseDesk';

export default function EnterpriseZeroTrustLeafPage({ params }: { params: { leaf: string } }) {
  return <EnterpriseDesk kind="zt" leaf={params.leaf} />;
}
