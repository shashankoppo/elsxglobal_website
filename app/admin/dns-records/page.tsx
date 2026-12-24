'use client';

import { useAdmin } from '../layout-client';
import { DnsDesk } from '../components/dns-desk';

export default function AdminDnsRecordsPage() {
  const context = useAdmin();
  if (!context) return null;
  return <DnsDesk showToast={context.showToast} mode="records" />;
}
