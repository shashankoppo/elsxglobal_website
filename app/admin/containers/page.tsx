'use client';

import { useAdmin } from '../layout-client';
import { ContainersDesk } from '../components/containers-desk';

export default function AdminContainersPage() {
  const context = useAdmin();
  if (!context) return null;
  return <ContainersDesk showToast={context.showToast} />;
}
