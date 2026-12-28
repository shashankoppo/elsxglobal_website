'use client';

import { useAdmin } from '../layout-client';
import { DomainDesk } from '../components/domain-desk';

export default function AdminDomainsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <DomainDesk showToast={context.showToast} />;
}
