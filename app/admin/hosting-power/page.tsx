'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminHostingPowerPage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="hosting_services" showToast={context.showToast} />;
}
