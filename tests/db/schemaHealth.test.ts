import { describe, expect, it } from 'vitest';
import { CRITICAL_TABLES } from '@/lib/db/schemaHealth';

describe('schemaHealth', () => {
  it('lists billing/admin critical tables', () => {
    expect(CRITICAL_TABLES).toContain('payment_settings');
    expect(CRITICAL_TABLES).toContain('site_settings');
    expect(CRITICAL_TABLES).toContain('hosting_orders');
    expect(CRITICAL_TABLES).toContain('admin_users');
    expect(CRITICAL_TABLES).toContain('transactions');
    expect(CRITICAL_TABLES).toContain('payment_transactions');
  });
});
