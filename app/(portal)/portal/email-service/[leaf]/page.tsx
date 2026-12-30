import { EmailServiceConsole } from '@/components/portal/desks/email-serviceConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function EmailServiceLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="email-service" leaf={params.leaf} />
      <EmailServiceConsole leaf={params.leaf} />
    </div>
  );
}
