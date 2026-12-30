'use client';

import { catalogAdminDesk } from '@/lib/admin/catalogDesk';
import { hasAdminPermission, type AdminRole } from '@/lib/billing/adminPrivilege';
import { CatalogInventoryDesk } from '../../components/catalog-inventory-desk';
import { useAdmin } from '../../layout-client';

export default function AdminCatalogKindPage({ params }: { params: { kind: string } }) {
  const context = useAdmin();
  if (!context) return null;
  const kind = String(params.kind || '').trim();
  const desk = catalogAdminDesk(kind);
  if (!desk) {
    return (
      <div className="rounded-lg border border-border p-6 text-[13px]">
        <div className="font-medium">Unknown catalog desk</div>
        <p className="mt-1 text-muted-foreground">This staff route only opens the 61 account catalog desks.</p>
      </div>
    );
  }
  const role = (context.admin?.role || 'none') as AdminRole;
  const canWrite = hasAdminPermission(role, 'admin.cloud.write');
  return (
    <CatalogInventoryDesk
      kind={desk.kind}
      label={desk.label}
      canWrite={canWrite}
      showToast={context.showToast}
    />
  );
}
