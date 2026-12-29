'use client';

import { useAdmin } from '../layout-client';
import { LogExplorer } from '../components/log-explorer';

export default function LogsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <LogExplorer role={context.admin?.role || 'none'} showToast={context.showToast} />;
}
