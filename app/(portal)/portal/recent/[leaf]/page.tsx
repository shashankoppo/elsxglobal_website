import { RecentDesk } from '../recent-desk';

export default function RecentLeafPage({ params }: { params: { leaf: string } }) {
  return <RecentDesk leaf={params.leaf} />;
}
