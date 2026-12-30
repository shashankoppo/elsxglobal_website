import { ApiTokensDesk } from '../api-tokens-desk';

export default function ApiTokensLeafPage({ params }: { params: { leaf: string } }) {
  return <ApiTokensDesk leaf={params.leaf} />;
}
