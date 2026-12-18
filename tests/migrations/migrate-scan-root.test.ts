import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');

describe('migrate.mjs scan root (R1)', () => {
  it('scans only supabase/migrations/*.sql non-recursively — not ops/rollbacks', () => {
    const migrateSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'migrate.mjs'), 'utf8');
    expect(migrateSrc).toMatch(/['"]supabase['"],\s*['"]migrations['"]/);
    expect(migrateSrc).toMatch(/readdirSync\(MIGRATIONS_DIR\)/);
    expect(migrateSrc).toMatch(/\.endsWith\('\.sql'\)/);
    expect(migrateSrc).not.toMatch(/ops\/rollbacks|migrations\/rollbacks/);

    const rollbackDir = path.join(ROOT, 'ops', 'rollbacks');
    expect(fs.existsSync(rollbackDir)).toBe(true);
    // Sibling outside scan root
    expect(path.resolve(rollbackDir).startsWith(path.resolve(ROOT, 'supabase'))).toBe(false);
  });
});
