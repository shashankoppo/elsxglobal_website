'use client';

import { useAdmin } from '../layout-client';
import { KvDesk } from '../components/kv-desk';

export default function AdminKvPage() {
  const context = useAdmin();
  if (!context) return null;
  return <KvDesk showToast={context.showToast} />;
}
