'use client';

import { useAdmin } from '../layout-client';
import { WafDesk } from '../components/waf-desk';

export default function AdminWafPage() {
  const context = useAdmin();
  if (!context) return null;
  return <WafDesk showToast={context.showToast} />;
}
