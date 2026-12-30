import { ApiTokensConsole } from '@/components/portal/desks/api-tokensConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function ApiTokensLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="api-tokens" leaf={params.leaf} />
      <ApiTokensConsole leaf={params.leaf} />
    </div>
  );
}
