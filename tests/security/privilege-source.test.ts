import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('privilege source and boot seed', () => {
  it('reads staff privilege from app_metadata only', () => {
    const privilege = read('lib/billing/adminPrivilege.ts');
    expect(privilege).not.toMatch(/MASTER_ADMIN_EMAIL/);
    expect(privilege).not.toMatch(/claims_admin/);
    const auth = read('lib/billing/adminAuth.ts');
    expect(auth).not.toMatch(/from\('admin_users'\)/);
    const helpers = read('lib/supabase/auth-helpers.ts');
    expect(helpers).toMatch(/isMasterAdminFromAppMetadata/);
    expect(helpers).not.toMatch(/claims_admin/);
  });

  it('does not re-promote the seed admin on every boot', () => {
    const migrate = read('scripts/migrate.mjs');
    expect(migrate).toMatch(/FROM auth\.users WHERE email = /);
    expect(migrate).not.toMatch(/SET user_id = v_admin_id, is_active = true, role = 'superadmin'/);
    expect(migrate).not.toMatch(/is_super_admin = true\n        WHERE id = v_admin_id/);
  });
});
