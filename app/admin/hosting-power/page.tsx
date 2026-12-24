'use client';

import { useAdmin } from '../layout-client';
import { HostingPowerDesk } from '../components/hosting-power-desk';

export default function AdminHostingPowerPage() {
  const context = useAdmin();
  if (!context) return null;
  return <HostingPowerDesk showToast={context.showToast} />;
}
