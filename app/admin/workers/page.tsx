'use client';

import { useAdmin } from '../layout-client';
import { WorkersDesk } from '../components/workers-desk';

export default function AdminWorkersPage() {
  const context = useAdmin();
  if (!context) return null;
  return <WorkersDesk showToast={context.showToast} />;
}
