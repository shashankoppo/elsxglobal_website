'use client';

import { useAdmin } from '../layout-client';
import {
  ALL_ADMIN_PERMISSIONS,
  NAV_PERMISSION,
  PERMISSION_LABELS,
  STAFF_ROLE_LABELS,
  STAFF_ROLE_SUMMARIES,
  STAFF_ROLES,
  filterAdminNav,
  permissionMatrix,
  staffRoleLabel,
} from '@/lib/admin/access';
import { ADMIN_NAV } from '@/lib/admin/nav';
import type { AdminRole } from '@/lib/billing/adminPrivilege';

export default function AdminAccessPage() {
  const context = useAdmin();
  if (!context) return null;
  const role = (context.admin?.role || 'none') as AdminRole;
  const myDesks = filterAdminNav(role).flatMap((section) => section.items);
  const matrix = permissionMatrix();

  return (
    <div className="space-y-6">
      <div className="console-header">
        <div>
          <h1>Access matrix</h1>
          <p className="text-[13px] text-muted-foreground mt-1">
            Staff privilege comes from GoTrue app_metadata. Desks you cannot open stay hidden. API writes still return 403 when the role is insufficient.
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-border p-4">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Signed-in role</p>
        <p className="text-lg font-semibold mt-1">{staffRoleLabel(role)}</p>
        <p className="text-sm text-muted-foreground mt-1">
          {role !== 'none' ? STAFF_ROLE_SUMMARIES[role] : 'No staff role is assigned.'}
        </p>
        <p className="text-[12px] text-muted-foreground mt-3">
          Open desks for this session: {myDesks.map((item) => item.label).join(' · ') || 'none'}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {STAFF_ROLES.map((staffRole) => (
          <div key={staffRole} className={`rounded-lg border p-4 ${staffRole === role ? 'border-signal/50 bg-signal/5' : 'border-border'}`}>
            <div className="font-medium">{STAFF_ROLE_LABELS[staffRole]}</div>
            <p className="text-xs text-muted-foreground mt-1">{STAFF_ROLE_SUMMARIES[staffRole]}</p>
            <p className="text-[11px] text-muted-foreground mt-2">
              {filterAdminNav(staffRole).reduce((count, section) => count + section.items.length, 0)} desks
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-border overflow-x-auto">
        <table className="w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2">Capability</th>
              {STAFF_ROLES.map((staffRole) => (
                <th key={staffRole} className="px-3 py-2">
                  {STAFF_ROLE_LABELS[staffRole]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row) => (
              <tr key={row.permission} className="border-t border-border/40">
                <td className="px-3 py-2">
                  <div className="font-medium">{row.label}</div>
                  <div className="text-[10px] font-mono text-muted-foreground">{row.permission}</div>
                </td>
                {STAFF_ROLES.map((staffRole) => (
                  <td key={staffRole} className="px-3 py-2">
                    {row.roles[staffRole] ? 'Yes' : '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border border-border overflow-x-auto">
        <table className="w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-border/50 bg-muted/20 text-[10px] uppercase tracking-wider text-muted-foreground">
              <th className="px-3 py-2">Desk</th>
              <th className="px-3 py-2">Required capability</th>
              {STAFF_ROLES.map((staffRole) => (
                <th key={staffRole} className="px-3 py-2">
                  {STAFF_ROLE_LABELS[staffRole]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ADMIN_NAV.flatMap((section) =>
              section.items.map((item) => (
                <tr key={item.id} className="border-t border-border/40">
                  <td className="px-3 py-2">
                    <div className="font-medium">{item.label}</div>
                    <div className="text-[11px] text-muted-foreground">{item.manages}</div>
                  </td>
                  <td className="px-3 py-2 font-mono text-[10px]">{NAV_PERMISSION[item.id] || 'admin.approvals'}</td>
                  {STAFF_ROLES.map((staffRole) => (
                    <td key={staffRole} className="px-3 py-2">
                      {filterAdminNav(staffRole)
                        .flatMap((group) => group.items)
                        .some((desk) => desk.id === item.id)
                        ? 'Open'
                        : '—'}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-[12px] text-muted-foreground">
        {ALL_ADMIN_PERMISSIONS.length} capabilities · {Object.keys(PERMISSION_LABELS).length} labeled. Assign roles on the Staff roster. Master only.
      </p>
    </div>
  );
}
