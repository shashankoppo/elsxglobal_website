'use client';

import { useAdmin } from '../layout-client';
import { SecurityTab } from '../components/security-tab';
import { DemoNotLiveBanner } from '../components/demo-banner';

export default function AdminSecurityPage() {
  const context = useAdmin();
  if (!context) return null;
  const { showToast } = context;

  return (
    <div>
      <DemoNotLiveBanner surface="DDoS / WAF" />
      <SecurityTab showToast={showToast} />
    </div>
  );
}
