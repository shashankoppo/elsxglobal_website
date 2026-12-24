'use client';

import { useAdmin } from '../layout-client';
import { TunnelsDesk } from '../components/tunnels-desk';

export default function AdminTunnelsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <TunnelsDesk showToast={context.showToast} />;
}
