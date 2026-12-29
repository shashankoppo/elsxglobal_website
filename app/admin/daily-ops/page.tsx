'use client';

import { useAdmin } from '../layout-client';
import { DailyOpsDesk } from '../components/daily-ops-desk';

export default function DailyOpsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <DailyOpsDesk role={context.admin?.role || 'none'} me={context.admin?.email || ''} showToast={context.showToast} />;
}
