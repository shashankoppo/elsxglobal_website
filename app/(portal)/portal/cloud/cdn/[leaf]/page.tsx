import { CdnDeskLeaf } from '../cdn-desk-leaf';

export default function CdnLeafPage({ params }: { params: { leaf: string } }) {
  return <CdnDeskLeaf leaf={params.leaf} />;
}
