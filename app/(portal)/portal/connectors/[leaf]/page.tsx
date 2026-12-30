import { ConnectorsDesk } from '../connectors-desk';

export default function ConnectorsLeafPage({ params }: { params: { leaf: string } }) {
  return <ConnectorsDesk leaf={params.leaf} />;
}
