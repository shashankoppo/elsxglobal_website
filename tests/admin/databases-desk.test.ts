import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPerformAdminAction } from '@/lib/billing/adminPrivilege';
import {
  MANAGED_DB_STAFF_SELECT,
  MANAGED_DB_STAFF_SELECT_WITH_SECRET,
  databaseMatchesQuery,
  databasesInventoryEmptyCopy,
  mapAdminDatabase,
  mapStaffDatabaseRow,
  planStaffManagedDbHost,
  staffManagedDbBackendCopy,
  storedConnectionNote,
  stripDatabaseSecrets,
  summarizeManagedDatabases,
} from '@/lib/admin/databasesDesk';

const ROOT = process.cwd();

function read(rel: string) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('admin managed-database desk', () => {
  it('maps stored inventory without passwords, PITR, or a live fleet', () => {
    const pending = mapAdminDatabase(
      {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222',
        tenant_id: '22222222-2222-4222-8222-222222222222',
        name: 'orders',
        engine: 'postgres',
        version: '17',
        plan: 'starter',
        status: 'active',
        host: null,
        password_hash: 'super-secret-hash',
        created_at: '2026-12-01T00:00:00.000Z',
      },
      'owner@example.com',
    );
    expect(pending.ownerEmail).toBe('owner@example.com');
    expect(pending.status).toBe('provisioning');
    expect(pending.hostLabel).toBe('Pending host assignment');
    expect(pending.statusLabel).toBe('Pending host assignment');
    expect(pending.connection.published).toBe(false);
    expect(pending.connection.passwordPublished).toBe(false);
    expect(pending.queryRunnerAvailable).toBe(false);
    expect(JSON.stringify(pending)).not.toMatch(/password_hash|super-secret-hash|pitr|replica fleet|rds\.amazonaws/i);

    const issued = mapAdminDatabase(
      {
        id: 'db2',
        name: 'billing',
        engine: 'mysql',
        host: 'db.example.test',
        port: 3306,
        database_name: 'billing',
        username: 'app_user',
        password_hash: 'another-secret',
        status: 'active',
      },
      '',
    );
    expect(issued.hostRecorded).toBe(true);
    expect(issued.connection.connectionString).toBe('mysql://app_user@db.example.test:3306/billing');
    expect(issued.connection.connectionString).not.toMatch(/secret|password/i);
    expect(JSON.stringify(issued)).not.toMatch(/password_hash|another-secret/);
    expect(storedConnectionNote(issued.connection)).toMatch(/Password is not returned/);
  });

  it('searches across owner email, tenant, engine, and plan', () => {
    const database = mapAdminDatabase(
      {
        id: 'abcd',
        name: 'invoices',
        tenant_id: 'tenant-9',
        engine: 'postgres',
        plan: 'pro',
        status: 'provisioning',
      },
      'buyer@example.com',
    );
    expect(databaseMatchesQuery(database, 'buyer@')).toBe(true);
    expect(databaseMatchesQuery(database, 'tenant-9')).toBe(true);
    expect(databaseMatchesQuery(database, 'postgres')).toBe(true);
    expect(databaseMatchesQuery(database, 'pro')).toBe(true);
    expect(databaseMatchesQuery(database, 'missing')).toBe(false);
  });

  it('strips password and credential-like fields and omits them from the staff select', () => {
    const cleaned = stripDatabaseSecrets({
      name: 'orders',
      password_hash: 'hash',
      password: 'plain',
      tenant_id: 'u1',
    });
    expect(cleaned).toEqual({ name: 'orders', tenant_id: 'u1' });
    expect(MANAGED_DB_STAFF_SELECT).not.toMatch(/password/i);
    expect(MANAGED_DB_STAFF_SELECT).not.toMatch(/connection_secret/);
    expect(MANAGED_DB_STAFF_SELECT).toMatch(/host/);
    expect(MANAGED_DB_STAFF_SELECT_WITH_SECRET).toMatch(/connection_secret/);
    const mapped = mapStaffDatabaseRow(
      {
        id: 'db3',
        name: 'orders',
        engine: 'postgres',
        host: 'db.example.test',
        port: 5432,
        database_name: 'orders',
        username: 'app_user',
        connection_secret: 'never-return-this',
        status: 'active',
      },
      '',
    );
    expect(mapped.queryRunnerAvailable).toBe(true);
    expect(JSON.stringify(mapped)).not.toMatch(/never-return-this|connection_secret/);
  });

  it('plans a staff host record without accepting URLs or empty secrets', () => {
    expect(planStaffManagedDbHost({ host: 'postgres://x', databaseName: 'app', username: 'app_user', secret: 's' }).ok).toBe(false);
    expect(planStaffManagedDbHost({ host: 'db.example.test', databaseName: 'app', username: 'app_user', secret: '' }).ok).toBe(false);
    const planned = planStaffManagedDbHost({
      host: 'db.example.test',
      port: 5432,
      databaseName: 'app',
      username: 'app_user',
      secret: 'stored-secret',
      engine: 'postgres',
      currentStatus: 'provisioning',
    });
    expect(planned).toMatchObject({ ok: true, host: 'db.example.test', status: 'active' });
  });

  it('keeps empty inventory distinct from a failed load', () => {
    expect(databasesInventoryEmptyCopy(false)).toMatchObject({
      title: 'No managed databases',
      hint: 'Empty is correct — nothing is simulated.',
    });
    expect(databasesInventoryEmptyCopy(true).title).toBe('Inventory unavailable');
    expect(databasesInventoryEmptyCopy(true).hint).toMatch(/not an empty catalog/);
    expect(summarizeManagedDatabases([])).toMatchObject({ databases: 0, pendingHost: 0, hostRecorded: 0 });
  });

  it('reports honest backend copy without inventing PITR or a live RDS fleet', () => {
    const copy = staffManagedDbBackendCopy();
    expect(copy.fleet).toBe(false);
    expect(copy.queryRunner.available).toBe(false);
    expect(copy.detail).toMatch(/Passwords are never returned/);
    expect(copy.detail).toMatch(/does not operate a live RDS/);
    expect(copy.detail).not.toMatch(/PITR is enabled|replica fleet is live/i);
  });

  it('keeps the staff desk session-gated and lets ops record a host without returning the secret', () => {
    const adminRoute = read('app/api/admin/route.ts');
    const adminPage = read('app/admin/databases/page.tsx');
    const desk = read('app/admin/components/databases-desk.tsx');
    expect(adminRoute).toMatch(/auth\.getUser\(\)/);
    expect(adminRoute).toMatch(/list-managed-db-inventory/);
    expect(adminRoute).toMatch(/record-managed-db-host/);
    expect(adminRoute).toMatch(/MANAGED_DB_INVENTORY_FAILED/);
    expect(adminRoute).toMatch(/Managed database inventory could not be loaded/);
    expect(adminRoute).toMatch(/MANAGED_DB_STAFF_SELECT/);
    expect(adminPage).toMatch(/DatabasesDesk/);
    expect(adminPage).not.toMatch(/CloudResourceConsole/);
    expect(desk).toMatch(/list-managed-db-inventory/);
    expect(desk).toMatch(/record-managed-db-host/);
    expect(desk).toMatch(/databasesInventoryEmptyCopy/);
    expect(desk).toMatch(/not an empty catalog|emptyCopy/);
    expect(desk).not.toMatch(/Play\/Pause|PITR browser|replica console/);
    expect(canPerformAdminAction('ops_admin', 'list-managed-db-inventory')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'list-managed-db-inventory')).toBe(true);
    expect(canPerformAdminAction('none', 'list-managed-db-inventory')).toBe(false);
    expect(canPerformAdminAction('ops_admin', 'record-managed-db-host')).toBe(true);
    expect(canPerformAdminAction('readonly_admin', 'record-managed-db-host')).toBe(false);
    expect(canPerformAdminAction('none', 'record-managed-db-host')).toBe(false);
  });
});
