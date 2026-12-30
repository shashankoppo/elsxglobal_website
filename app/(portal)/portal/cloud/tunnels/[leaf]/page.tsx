import { TunnelsDeskLeaf } from '../tunnels-desk-leaf';

export default function TunnelsLeafPage({ params }: { params: { leaf: string } }) {
  return <TunnelsDeskLeaf leaf={params.leaf} />;
}
