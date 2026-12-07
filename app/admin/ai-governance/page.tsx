'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminAiGovernancePage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="ai_providers" showToast={context.showToast} />;
}
