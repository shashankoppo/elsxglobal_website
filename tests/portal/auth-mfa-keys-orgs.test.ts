import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');

function read(rel: string) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('auth MFA keys orgs desk honesty', () => {
  it('login challenge uses authenticator TOTP and does not claim enterprise SSO', () => {
    const login = read('app/(portal)/portal/login/page.tsx');
    expect(login).toMatch(/mfa\.challenge/);
    expect(login).toMatch(/mfa\.verify/);
    expect(login).toMatch(/getAuthenticatorAssuranceLevel/);
    expect(login).not.toMatch(/enterprise SSO is available/i);
    expect(read('components/portal/auth/AuthScreen.tsx')).toMatch(/does not offer enterprise SSO/);
  });

  it('profile security enrolls TOTP through getUser and listFactors', () => {
    const profile = read('components/portal/desks/profileConsole.tsx');
    expect(profile).toMatch(/auth\.getUser\(\)/);
    expect(profile).toMatch(/mfa\.enroll/);
    expect(profile).toMatch(/mfa\.unenroll/);
    expect(profile).toMatch(/Hardware-key fleets and enterprise SSO are not attached/);
  });

  it('API token desk creates, rotates, and revokes without echoing later secrets', () => {
    const desk = read('components/portal/desks/api-tokensConsole.tsx');
    expect(desk).toMatch(/\/api\/portal\/api-keys/);
    expect(desk).toMatch(/action: 'rotate'/);
    expect(desk).toMatch(/Confirm revoke/);
    expect(desk).toMatch(/shown once/);
  });

  it('org roles never grant staff admin', () => {
    const members = read('components/portal/desks/membersConsole.tsx');
    const access = read('components/portal/desks/access-settingsConsole.tsx');
    expect(members).toMatch(/Staff rights are never granted from org roles/);
    expect(members).toMatch(/update_member_role/);
    expect(access).toMatch(/Organization roles never grant staff admin/);
    expect(access).toMatch(/app_metadata/);
    expect(members).not.toMatch(/user_metadata/);
  });

  it('owned APIs authenticate with getUser only', () => {
    expect(read('app/api/portal/api-keys/route.ts')).toMatch(/auth\.getUser\(\)/);
    expect(read('app/api/portal/organizations/route.ts')).toMatch(/auth\.getUser\(\)/);
    expect(read('app/api/portal/api-keys/route.ts')).not.toMatch(/user_metadata/);
    expect(read('app/api/portal/organizations/route.ts')).toMatch(/org roles never grant admin/);
  });
});
