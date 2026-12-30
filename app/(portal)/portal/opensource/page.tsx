import { OssStackConsole } from '@/components/portal/desks/oss-stackConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function OpensourceStackPage() {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="oss-stack" leaf="overview" />
      <OssStackConsole leaf="overview" />
    </div>
  );
}
