'use client';

import { useAdmin } from '../layout-client';
import { StorageTab } from '../components/storage-tab';
import { DemoNotLiveBanner } from '../components/demo-banner';

export default function AdminStoragePage() {
  const context = useAdmin();
  if (!context) return null;
  const { showToast } = context;

  return (
    <div>
      <DemoNotLiveBanner surface="VaultR2 Storage" />
      <StorageTab showToast={showToast} />
    </div>
  );
}
