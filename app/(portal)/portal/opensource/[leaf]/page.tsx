import { OssStackConsole } from '@/components/portal/desks/oss-stackConsole';
import { DeskWorkflow } from '@/components/portal/DeskWorkflow';

export default function OpensourceLeafPage({ params }: { params: { leaf: string } }) {
  return (
    <div className="space-y-4">
      <DeskWorkflow deskId="oss-stack" leaf={params.leaf} />
      <OssStackConsole leaf={params.leaf} />
    </div>
  );
}
