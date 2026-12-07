'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminKvPage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="kv" showToast={context.showToast} />;
}
