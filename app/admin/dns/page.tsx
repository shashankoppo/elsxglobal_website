'use client';

import { useAdmin } from '../layout-client';
import { DnsTab } from '../components/dns-tab';
import { DemoNotLiveBanner } from '../components/demo-banner';

export default function AdminDnsPage() {
  const context = useAdmin();
  if (!context) return null;
  const { showToast } = context;

  return (
    <div>
      <DemoNotLiveBanner surface="Anycast DNS" />
      <DnsTab showToast={showToast} />
    </div>
  );
}
