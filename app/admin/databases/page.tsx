'use client';

import { useAdmin } from '../layout-client';
import { DatabasesDesk } from '../components/databases-desk';

export default function AdminDatabasesPage() {
  const context = useAdmin();
  if (!context) return null;
  return <DatabasesDesk showToast={context.showToast} />;
}
