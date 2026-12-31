import { EntZtConsole } from '@/components/portal/desks/ent-ztConsole';

export default function EnterpriseZeroTrustLeafPage({ params }: { params: { leaf: string } }) {
  return <EntZtConsole leaf={params.leaf} />;
}
