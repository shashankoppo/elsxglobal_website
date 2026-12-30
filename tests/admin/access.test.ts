import { describe, expect, it } from 'vitest';
import { ADMIN_NAV } from '@/lib/admin/nav';
import {
  NAV_PERMISSION,
  canAccessAdminPath,
  canAccessNavItem,
  filterAdminNav,
  permissionMatrix,
  resolveAdminNavId,
} from '@/lib/admin/access';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';

describe('staff desk access', () => {
  it('maps every admin nav item to a capability', () => {
    const ids = ADMIN_NAV.flatMap((section) => section.items.map((item) => item.id));
    for (const id of ids) {
      expect(NAV_PERMISSION[id], id).toBeTruthy();
    }
    expect(ids).toContain('access');
    expect(ids).toContain('emails');
  });

  it('hides desks a scoped role cannot use', () => {
    const support = filterAdminNav('support_admin').flatMap((section) => section.items.map((item) => item.id));
    const billing = filterAdminNav('billing_admin').flatMap((section) => section.items.map((item) => item.id));
    const ops = filterAdminNav('ops_admin').flatMap((section) => section.items.map((item) => item.id));
    const readonly = filterAdminNav('readonly_admin').flatMap((section) => section.items.map((item) => item.id));

    expect(support).toContain('tickets');
    expect(support).toContain('emails');
    expect(support).not.toContain('settings-payment');
    expect(support).not.toContain('approval-queue');

    expect(billing).toContain('orders');
    expect(billing).toContain('settings-payment');
    expect(billing).not.toContain('tickets');
    expect(billing).not.toContain('terminal');

    expect(ops).toContain('settings-nodes');
    expect(ops).toContain('terminal');
    expect(ops).not.toContain('settings-payment');

    expect(readonly).toContain('overview');
    expect(readonly).toContain('emails');
    expect(readonly).toContain('staff');
    expect(canAccessNavItem('readonly_admin', 'users')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'set-admin-role')).toBe(false);
    expect(canAccessAdminPath('support_admin', '/admin/settings-payment/')).toBe(false);
    expect(canAccessAdminPath('master', '/admin/settings-payment/')).toBe(true);
    expect(resolveAdminNavId('logs')).toBe('logs');
    expect(resolveAdminNavId('catalog-logs')).toBe('catalog-logs');
    expect(canAccessNavItem('ops_admin', 'logs')).toBe(true);
    expect(canAccessNavItem('ops_admin', 'catalog-logs')).toBe(true);
    expect(canAccessAdminPath('master', '/admin/catalog/logs/')).toBe(true);
    expect(canAccessAdminPath('none', '/admin/overview/')).toBe(false);
  });

  it('keeps API guards aligned with compose and session actions', () => {
    expect(canPerformAdminAction('support_admin', 'send-staff-mail')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'send-staff-mail')).toBe(false);
    expect(canPerformAdminAction('billing_admin', 'staff-session')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'unsuppress-mail-recipient')).toBe(false);
    expect(canPerformAdminAction('master', 'preview-mail-template')).toBe(true);
    expect(canPerformAdminAction('master', 'create-customer-user')).toBe(true);
    expect(canPerformAdminAction('support_admin', 'create-customer-user')).toBe(false);
    expect(canPerformAdminAction('master', 'delete-customer-user')).toBe(true);
    expect(canPerformAdminAction('support_admin', 'update-customer-user')).toBe(false);
    expect(permissionMatrix().some((row) => row.permission === 'admin.tickets.write' && row.roles.support_admin)).toBe(true);
  });
});
