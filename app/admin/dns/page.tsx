'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminDnsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="dns_zones" showToast={context.showToast} />;
}
