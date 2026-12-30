import { ApiTokensConsole } from '@/components/portal/desks/api-tokensConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function ApiTokensPage() {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="api-tokens" leaf="overview" />
      <ApiTokensConsole leaf="overview" />
    </div>
  );
}
