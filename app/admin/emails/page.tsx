'use client';
import { useAdmin } from '../layout-client';
import { MailDesk } from '../components/mail-desk';

export default function AdminPage() {
  const context = useAdmin();
  if (!context) return null;
  return <MailDesk />;
}
