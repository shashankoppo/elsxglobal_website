import { UniqueDeskLeaf } from '@/components/portal/UniqueDeskLeaf';

export default function NotificationsLeafPage({ params }: { params: { leaf: string } }) {
  return <UniqueDeskLeaf deskId="alerts" leaf={params.leaf} />;
}
