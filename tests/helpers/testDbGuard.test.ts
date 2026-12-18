import { afterEach, describe, expect, it } from 'vitest';
import { assertTestDbGuard, parseDatabaseHost, TestDbGuardError } from './testDbGuard';

const PREV = {
  TEST_DB_GUARD: process.env.TEST_DB_GUARD,
  DATABASE_URL: process.env.DATABASE_URL,
};

afterEach(() => {
  process.env.TEST_DB_GUARD = PREV.TEST_DB_GUARD;
  process.env.DATABASE_URL = PREV.DATABASE_URL;
});

describe('testDbGuard (A1)', () => {
  it('parses hosts from DATABASE_URL', () => {
    expect(parseDatabaseHost('postgresql://postgres:x@127.0.0.1:54322/postgres')).toBe(
      '127.0.0.1'
    );
    expect(parseDatabaseHost('postgresql://postgres:x@db:5432/postgres')).toBe('db');
  });

  it('refuses without TEST_DB_GUARD=1', () => {
    delete process.env.TEST_DB_GUARD;
    process.env.DATABASE_URL = 'postgresql://postgres:x@127.0.0.1:54322/postgres';
    expect(() => assertTestDbGuard()).toThrow(TestDbGuardError);
  });

  it('allows localhost with guard', () => {
    process.env.TEST_DB_GUARD = '1';
    const url = 'postgresql://postgres:x@127.0.0.1:54322/postgres';
    expect(assertTestDbGuard(url)).toBe(url);
  });

  it('refuses production-looking hosts', () => {
    process.env.TEST_DB_GUARD = '1';
    expect(() =>
      assertTestDbGuard('postgresql://postgres:x@db.elsxglobal.com:5432/postgres')
    ).toThrow(/production|Refusing/i);
  });

  it('refuses unknown hosts even with guard', () => {
    process.env.TEST_DB_GUARD = '1';
    expect(() =>
      assertTestDbGuard('postgresql://postgres:x@evil.example:5432/postgres')
    ).toThrow(/Refusing DB host/);
  });
});
