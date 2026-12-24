'use client';

import { useAdmin } from '../layout-client';
import { CdnDesk } from '../components/cdn-desk';

export default function AdminCdnPage() {
  const context = useAdmin();
  if (!context) return null;
  return <CdnDesk showToast={context.showToast} />;
}
