import { afterEach, describe, expect, it } from 'vitest';
import { getCandidateDatabaseUrls, publicDbErrorMessage } from '@/lib/db/pgFallback';

const PREV = {
  DATABASE_URL: process.env.DATABASE_URL,
  SUPABASE_DB_URL: process.env.SUPABASE_DB_URL,
  POSTGRES_URL: process.env.POSTGRES_URL,
  POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD,
};

afterEach(() => {
  process.env.DATABASE_URL = PREV.DATABASE_URL;
  process.env.SUPABASE_DB_URL = PREV.SUPABASE_DB_URL;
  process.env.POSTGRES_URL = PREV.POSTGRES_URL;
  process.env.POSTGRES_PASSWORD = PREV.POSTGRES_PASSWORD;
});

describe('getCandidateDatabaseUrls', () => {
  it('rewrites supabase-db to db and prefers db first', () => {
    process.env.DATABASE_URL = 'postgresql://postgres:secret@supabase-db:5432/postgres';
    process.env.POSTGRES_PASSWORD = 'secret';
    delete process.env.SUPABASE_DB_URL;
    delete process.env.POSTGRES_URL;

    const urls = getCandidateDatabaseUrls();
    expect(urls[0]).toContain('@db:5432');
    expect(urls.some((u) => u.includes('@supabase-db:'))).toBe(true);
    expect(urls.findIndex((u) => u.includes('@db:'))).toBeLessThan(
      urls.findIndex((u) => u.includes('@supabase-db:'))
    );
  });
});

describe('publicDbErrorMessage', () => {
  it('hides Docker DNS hostnames from admin UI', () => {
    expect(publicDbErrorMessage(new Error('getaddrinfo EAI_AGAIN supabase-db'))).toBe(
      'Database temporarily unreachable. Wait a few seconds and retry.'
    );
  });
});
