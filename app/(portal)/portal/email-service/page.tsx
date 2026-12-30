import { EmailServiceConsole } from '@/components/portal/desks/email-serviceConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function EmailServicePage() {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="email-service" leaf="overview" />
      <EmailServiceConsole leaf="overview" />
    </div>
  );
}
