'use client';

import { useAdmin } from '../layout-client';
import { WorkersTab } from '../components/workers-tab';
import { DemoNotLiveBanner } from '../components/demo-banner';

export default function AdminWorkersPage() {
  const context = useAdmin();
  if (!context) return null;
  const { showToast } = context;

  return (
    <div>
      <DemoNotLiveBanner surface="Edge Workers" />
      <WorkersTab showToast={showToast} />
    </div>
  );
}
