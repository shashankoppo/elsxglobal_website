import { describe, expect, it } from 'vitest';
import {
  QUERY_RUNNER_ABSENT,
  QUERY_RUNNER_SELECT,
  queryRunnerForInstance,
  catalogPlans,
  connectionFields,
  engineLabel,
  normalizeRegion,
  observedStatus,
  recordedHost,
  resolveManagedDbPlan,
  sanitizeDatabaseName,
  sanitizeEngine,
  statusLabel,
  storageGbFromPlan,
} from '@/lib/managed-db/inventory';
import { getPlan } from '@/lib/platform/plan-registry';

describe('managed database inventory', () => {
  it('normalizes names and engines without accepting unsafe identifiers', () => {
    expect(sanitizeDatabaseName('Orders DB')).toBe('orders-db');
    expect(sanitizeDatabaseName('a')).toBeNull();
    expect(sanitizeDatabaseName('../etc')).toBeNull();
    expect(sanitizeEngine('PostgreSQL')).toBe('postgres');
    expect(sanitizeEngine('mysql')).toBe('mysql');
    expect(sanitizeEngine('redis')).toBeNull();
  });

  it('resolves size and price from the managed_db plan catalog', () => {
    const starter = resolveManagedDbPlan('db-starter');
    const pro = resolveManagedDbPlan('pro');
    expect(starter?.id).toBe('db-starter');
    expect(pro?.id).toBe('db-pro');
    expect(resolveManagedDbPlan('vps-standard')).toBeNull();
    expect(storageGbFromPlan(starter!)).toBe(20);
    expect(storageGbFromPlan(pro!)).toBe(100);
    expect(catalogPlans().map((plan) => plan.id)).toEqual(['db-starter', 'db-pro', 'db-enterprise']);
    expect(getPlan('db-enterprise')?.price_monthly_paise).toBe(799900);
  });

  it('treats a host as published only when a real host string is stored', () => {
    expect(recordedHost('db.internal.example')).toBe('db.internal.example');
    expect(recordedHost('postgres://user:secret@db.example:5432/app')).toBeNull();
    expect(recordedHost('')).toBeNull();
    const pending = connectionFields({ engine: 'postgres', host: null, port: 5432, database_name: 'app' });
    expect(pending.published).toBe(false);
    expect(pending.connectionString).toBeNull();
    expect(pending.passwordPublished).toBe(false);

    const published = connectionFields({
      engine: 'postgres',
      host: 'db.example.test',
      port: 5432,
      database_name: 'app',
      username: 'app_user',
    });
    expect(published.published).toBe(true);
    expect(published.connectionString).toBe('postgresql://app_user@db.example.test:5432/app');
    expect(published.connectionString).not.toMatch(/secret|password/i);
  });

  it('does not mark an instance active without a recorded host', () => {
    expect(observedStatus('active', null)).toBe('provisioning');
    expect(observedStatus('active', 'db.example.test')).toBe('active');
    expect(statusLabel('provisioning', null)).toBe('Pending host assignment');
    expect(normalizeRegion('mumbai')).toBe('ap-south-1');
    expect(engineLabel('mysql', '8')).toBe('MySQL 8');
    expect(QUERY_RUNNER_ABSENT.available).toBe(false);
    expect(QUERY_RUNNER_SELECT.available).toBe(true);
    expect(queryRunnerForInstance({ engine: 'postgres', host: 'db.example.test' }).available).toBe(false);
    expect(
      queryRunnerForInstance({
        engine: 'postgres',
        host: 'db.example.test',
        username: 'app_user',
        database_name: 'app',
      }).available,
    ).toBe(true);
    expect(
      queryRunnerForInstance({
        engine: 'postgres',
        host: 'db.example.test',
        username: 'app_user',
        database_name: 'app',
        credentialsRecorded: false,
      }).available,
    ).toBe(false);
    expect(queryRunnerForInstance({ engine: 'mysql', host: 'db.example.test', username: 'app_user', database_name: 'app' }).available).toBe(false);
    expect(queryRunnerForInstance({ engine: 'postgres', host: null }).available).toBe(false);
  });
});
