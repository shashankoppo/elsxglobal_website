import { describe, it, expect } from 'vitest';
import {
  buildGstExportRows,
  gstRowsToCsv,
  summarizeGstRows,
} from '@/lib/billing/gstExport';
import {
  buildStaffAppMetadataPatch,
  isUuid,
  parseAssignableStaffRole,
} from '@/lib/billing/adminRoleSync';
import { resolveAdminRoleFromAppMetadata } from '@/lib/billing/adminPrivilege';
import { resolveMeterUnitPricePaise } from '@/lib/orchestration/meterRates';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';

describe('S-01 GST export honesty', () => {
  it('builds rows from live invoices and never invents samples', () => {
    const rows = buildGstExportRows(
      [
        {
          id: 'inv-1',
          invoice_number: 'VH-1001',
          user_id: 'u1',
          amount: 1000,
          tax_amount: 180,
          total: 1180,
          status: 'paid',
          created_at: '2026-12-01T10:00:00.000Z',
          gst_number: '27AAACG0182E1Z8',
          customer_name: 'Acme',
          place_of_supply: '27-Maharashtra',
        },
        {
          id: 'inv-void',
          invoice_number: 'VH-1002',
          amount: 500,
          tax_amount: 90,
          total: 590,
          status: 'void',
          created_at: '2026-12-01T11:00:00.000Z',
        },
      ],
      { taxPeriod: '2026-12' }
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].invoiceNumber).toBe('VH-1001');
    expect(rows[0].storedTaxPaise).toBe(18000);
    expect(rows[0].taxSplitKnown).toBe(false);
    expect(rows[0].cgstPaise + rows[0].sgstPaise + rows[0].igstPaise).toBe(0);
    const empty = buildGstExportRows([], { taxPeriod: '2026-12' });
    expect(empty).toHaveLength(0);
    expect(gstRowsToCsv(empty).split('\n')).toHaveLength(1); // header only
    expect(summarizeGstRows(rows).count).toBe(1);
  });
});

describe('D-05 admin role app_metadata mirror', () => {
  it('parses assignable roles and builds trusted app_metadata', () => {
    expect(parseAssignableStaffRole('billing')).toBe('billing_admin');
    expect(parseAssignableStaffRole('garbage')).toBeNull();

    const masterMeta = buildStaffAppMetadataPatch({}, 'admin');
    expect(masterMeta.role).toBe('admin');
    expect(resolveAdminRoleFromAppMetadata({ app_metadata: masterMeta })).toBe('master');

    const billingMeta = buildStaffAppMetadataPatch({}, 'billing_admin');
    expect(billingMeta.admin_role).toBe('billing_admin');
    expect(resolveAdminRoleFromAppMetadata({ app_metadata: billingMeta })).toBe('billing_admin');

    const revoked = buildStaffAppMetadataPatch({ role: 'admin', admin_role: 'ops_admin' }, 'none');
    expect(revoked.role).toBeUndefined();
    expect(revoked.admin_role).toBeUndefined();
    expect(resolveAdminRoleFromAppMetadata({ app_metadata: revoked })).toBe('none');
  });

  it('gates set-admin-role to master via users.write permission', () => {
    expect(canPerformAdminAction('master', 'set-admin-role')).toBe(true);
    expect(canPerformAdminAction('billing_admin', 'set-admin-role')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'revoke-admin')).toBe(false);
    expect(canPerformAdminAction('billing_admin', 'export-gstr1')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'deliver-credentials')).toBe(false);
  });

  it('rejects truncated staff UUIDs so assign can fall back to email', () => {
    expect(isUuid('4d26b3bf')).toBe(false);
    expect(isUuid('4d26b3bf-1a2b-4c3d-8e4f-1234567890ab')).toBe(true);
  });
});

describe('A-03 registry-driven meter rates', () => {
  it('returns positive integer paise from plan-registry starters', () => {
    expect(Number.isInteger(resolveMeterUnitPricePaise('workers'))).toBe(true);
    expect(resolveMeterUnitPricePaise('workers')).toBeGreaterThan(0);
    expect(resolveMeterUnitPricePaise('storage')).toBeGreaterThan(0);
    expect(resolveMeterUnitPricePaise('tunnels')).toBeGreaterThan(0);
  });
});
