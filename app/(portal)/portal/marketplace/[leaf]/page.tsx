import { IntegrationAppsConsole } from '@/components/portal/desks/integration-appsConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function MarketplaceLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="integration-apps" leaf={params.leaf} />
      <IntegrationAppsConsole leaf={params.leaf} />
    </div>
  );
}
