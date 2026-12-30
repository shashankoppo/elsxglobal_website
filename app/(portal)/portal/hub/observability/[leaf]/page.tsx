import { ObservabilityDesk } from '../observability-desk';

export default function ObservabilityLeafPage({ params }: { params: { leaf: string } }) {
  return <ObservabilityDesk leaf={params.leaf} />;
}
