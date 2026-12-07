'use client';

import { useAdmin } from '../layout-client';
import { CloudResourceConsole } from '../components/cloud-resource-console';

export default function AdminTunnelsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <CloudResourceConsole kind="tunnels" showToast={context.showToast} />;
}
