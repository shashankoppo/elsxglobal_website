'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminDatabasesPage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="databases" showToast={context.showToast} />;
}
