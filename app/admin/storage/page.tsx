'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminStoragePage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="storage" showToast={context.showToast} />;
}
