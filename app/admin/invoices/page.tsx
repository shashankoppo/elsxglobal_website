'use client';
import { useAdmin } from '../layout-client';
import { InvoicesDesk } from '../components/invoices-desk';
import { summarizeInvoices } from '@/lib/admin/invoiceDesk';

export default function AdminPage() {
  const context = useAdmin();
  if (!context) return null;
  const { invoices, showToast, fetchInvoices } = context;
  return (
    <InvoicesDesk
      invoices={invoices}
      summary={summarizeInvoices(invoices)}
      showToast={showToast}
      onRefresh={fetchInvoices}
    />
  );
}
