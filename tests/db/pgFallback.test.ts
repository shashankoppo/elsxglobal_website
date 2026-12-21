import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getCandidateDatabaseUrls,
  getPgFallbackAllowedTables,
  publicDbErrorMessage,
} from '@/lib/db/pgFallback';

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

  it('does not mask NOT NULL invoice_number as connectivity', () => {
    const msg = publicDbErrorMessage(
      new Error('null value in column "invoice_number" of relation "hosting_invoices" violates not-null constraint')
    );
    expect(msg).not.toMatch(/temporarily unreachable/i);
    expect(msg).toMatch(/invoice number/i);
  });
});

describe('pgFallback allowlist drift', () => {
  it(
    'every pgInsertRow/pgFindOneByColumn/pgUpdateWhere table literal is allowlisted',
    () => {
      const root = path.resolve(__dirname, '../..');
      const roots = ['app', 'lib', 'scripts'].map((d) => path.join(root, d));
      const files: string[] = [];
      function walk(p: string) {
        if (!fs.existsSync(p)) return;
        const st = fs.statSync(p);
        if (st.isFile()) {
          if (/\.(ts|tsx|js|mjs)$/.test(p) && !p.includes('pgFallback.ts')) files.push(p);
          return;
        }
        for (const ent of fs.readdirSync(p)) {
          if (ent === 'node_modules' || ent === '.next') continue;
          walk(path.join(p, ent));
        }
      }
      for (const r of roots) walk(r);

      const re =
        /\b(?:pgInsertRow|pgFindOneByColumn|pgUpdateWhere)\(\s*['"]([a-z_][a-z0-9_]*)['"]/g;
      const referenced = new Set<string>();
      for (const f of files) {
        const src = fs.readFileSync(f, 'utf8');
        let m: RegExpExecArray | null;
        while ((m = re.exec(src))) referenced.add(m[1]);
      }

      const allowed = getPgFallbackAllowedTables();
      const missing = [...referenced].filter((t) => !allowed.has(t)).sort();
      expect(missing, `Tables referenced but missing from ALLOWED_TABLES: ${missing.join(', ')}`).toEqual(
        []
      );
    },
    60_000
  );
});
