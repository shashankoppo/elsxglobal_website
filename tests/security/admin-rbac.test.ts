import { describe, it, expect } from 'vitest';
import {
  canPerformAdminAction,
  hasAdminPermission,
  isMasterAdminFromAppMetadata,
  isStaffAdminFromAppMetadata,
  normalizeAdminUsersRole,
  resolveAdminRoleFromAppMetadata,
} from '@/lib/billing/adminPrivilege';
import { CONTACT } from '@/lib/contact';

describe('A-01 multi-role admin RBAC', () => {
  it('resolves master from app_metadata.role=admin', () => {
    expect(
      resolveAdminRoleFromAppMetadata({
        email: 'ops@example.com',
        app_metadata: { role: 'admin' },
      })
    ).toBe('master');
    expect(
      isStaffAdminFromAppMetadata({
        email: 'ops@example.com',
        app_metadata: { role: 'admin' },
      })
    ).toBe(true);
  });

  it('resolves scoped roles from app_metadata.admin_role', () => {
    expect(
      resolveAdminRoleFromAppMetadata({
        email: 'bill@example.com',
        app_metadata: { admin_role: 'billing_admin' },
      })
    ).toBe('billing_admin');
    expect(
      resolveAdminRoleFromAppMetadata({
        email: 'help@example.com',
        app_metadata: { role: 'support_admin' },
      })
    ).toBe('support_admin');
    expect(
      resolveAdminRoleFromAppMetadata({
        email: 'ops@example.com',
        app_metadata: { role: 'ops_admin' },
      })
    ).toBe('ops_admin');
  });

  it('never trusts empty app_metadata (forge surface)', () => {
    expect(
      resolveAdminRoleFromAppMetadata({
        email: 'attacker@evil.example',
        app_metadata: {},
      })
    ).toBe('none');
    expect(
      isStaffAdminFromAppMetadata({
        email: 'attacker@evil.example',
        app_metadata: {},
      })
    ).toBe(false);
    expect(isMasterAdminFromAppMetadata({ email: 'x@y.z', app_metadata: {} })).toBe(false);
    expect(
      isMasterAdminFromAppMetadata({
        email: CONTACT.email.general,
        app_metadata: {},
      })
    ).toBe(false);
    expect(
      resolveAdminRoleFromAppMetadata({
        email: CONTACT.email.general,
        app_metadata: { claims_admin: true },
      })
    ).toBe('none');
  });

  it('allows billing_admin to refund but not delete nodes', () => {
    expect(canPerformAdminAction('billing_admin', 'refund-order')).toBe(true);
    expect(canPerformAdminAction('billing_admin', 'save-payment-settings')).toBe(true);
    expect(canPerformAdminAction('billing_admin', 'delete-node')).toBe(false);
    expect(canPerformAdminAction('billing_admin', 'suspend-user')).toBe(false);
  });

  it('allows support_admin tickets but not refunds', () => {
    expect(canPerformAdminAction('support_admin', 'reply-ticket')).toBe(true);
    expect(canPerformAdminAction('support_admin', 'send-password-reset')).toBe(true);
    expect(canPerformAdminAction('support_admin', 'refund-order')).toBe(false);
    expect(canPerformAdminAction('support_admin', 'save-payment-settings')).toBe(false);
  });

  it('allows ops_admin provision but not payment settings', () => {
    expect(canPerformAdminAction('ops_admin', 'trigger-provision')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'save-node')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'save-payment-settings')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'refund-order')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'fulfill-onion-request')).toBe(true);
    expect(canPerformAdminAction('ops_admin', 'resend-onion-mail')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'fulfill-onion-request')).toBe(false);
    expect(canPerformAdminAction('readonly_admin', 'resend-onion-mail')).toBe(false);
  });

  it('readonly_admin can read/export but not mutate', () => {
    expect(canPerformAdminAction('readonly_admin', 'stats')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'get-orders')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'export-orders-csv')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'approve-order')).toBe(false);
    expect(canPerformAdminAction('readonly_admin', 'reply-ticket')).toBe(false);
  });

  it('master can perform any action including unmapped', () => {
    expect(canPerformAdminAction('master', 'refund-order')).toBe(true);
    expect(canPerformAdminAction('master', 'totally-unknown-action')).toBe(true);
  });

  it('none cannot perform anything', () => {
    expect(canPerformAdminAction('none', 'stats')).toBe(false);
    expect(hasAdminPermission('none', 'admin.access')).toBe(false);
  });

  it('normalizes admin_users.role strings', () => {
    expect(normalizeAdminUsersRole('billing')).toBe('billing_admin');
    expect(normalizeAdminUsersRole('SUPERADMIN')).toBe('master');
    expect(normalizeAdminUsersRole('viewer')).toBe('readonly_admin');
    expect(normalizeAdminUsersRole('garbage')).toBe('none');
  });
});
