'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminDnsRecordsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="dns_records" showToast={context.showToast} />;
}
