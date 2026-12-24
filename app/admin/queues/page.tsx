'use client';

import { useAdmin } from '../layout-client';
import { QueuesDesk } from '../components/queues-desk';

export default function AdminQueuesPage() {
  const context = useAdmin();
  if (!context) return null;
  return <QueuesDesk showToast={context.showToast} />;
}
