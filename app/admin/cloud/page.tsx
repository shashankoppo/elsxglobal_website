'use client';

import { useAdmin } from '../layout-client';
import { CloudTab } from '../components/cloud-tab';
import { DemoNotLiveBanner } from '../components/demo-banner';

export default function AdminCloudPage() {
  const context = useAdmin();
  if (!context) return null;
  const { showToast } = context;

  return (
    <div>
      <DemoNotLiveBanner surface="Cloud Infrastructure" />
      <CloudTab showToast={showToast} />
    </div>
  );
}
