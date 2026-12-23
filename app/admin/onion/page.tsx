'use client';

import { useAdmin } from '../layout-client';
import { OnionDesk } from '../components/onion-desk';

export default function AdminOnionPage() {
  const context = useAdmin();
  if (!context) return null;
  return <OnionDesk showToast={context.showToast} />;
}
