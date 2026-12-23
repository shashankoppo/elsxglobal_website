'use client';

import { useAdmin } from '../layout-client';
import { PagesDesk } from '../components/pages-desk';

export default function AdminPagesPage() {
  const context = useAdmin();
  if (!context) return null;
  return <PagesDesk showToast={context.showToast} />;
}
