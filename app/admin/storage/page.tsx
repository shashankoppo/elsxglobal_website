'use client';

import { useAdmin } from '../layout-client';
import { StorageDesk } from '../components/storage-desk';

export default function AdminStoragePage() {
  const context = useAdmin();
  if (!context) return null;
  return <StorageDesk showToast={context.showToast} />;
}
