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
    expect(read('app/api/iam/whoami/route.ts')).toMatch(/auth\.getUser\(\)/);
    expect(read('lib/supabase/auth-helpers.ts')).toMatch(/auth\.getUser\(\)/);
  });

  it('bound account and access leaves mount the complete consoles', () => {
    const bound = read('components/portal/BoundDeskLeaf.tsx');
    expect(bound).toMatch(/ProfileConsole/);
    expect(bound).toMatch(/MembersConsole/);
    expect(bound).toMatch(/ApiTokensConsole/);
    expect(bound).toMatch(/AccessSettingsConsole/);
    expect(bound).toMatch(/ZeroTrustDeskLeaf/);
    expect(read('app/(portal)/portal/app-access/page.tsx')).toMatch(/ZeroTrustDesk/);
    expect(read('components/zerotrust/ZeroTrustDesk.tsx')).toMatch(/Add application/);
    expect(read('components/zerotrust/ZeroTrustDesk.tsx')).toMatch(/Save settings/);
  });

  it('dex casb dlp and isolation consoles use leaf-specific editors', () => {
    const dex = read('components/portal/desks/dexConsole.tsx');
    const casb = read('components/portal/desks/casbConsole.tsx');
    const dlp = read('components/portal/desks/dlpConsole.tsx');
    const isolation = read('components/portal/desks/browser-isolationConsole.tsx');
    expect(dex).not.toMatch(/CatalogRecordDesk/);
    expect(casb).not.toMatch(/CatalogRecordDesk/);
    expect(dlp).not.toMatch(/CatalogRecordDesk/);
    expect(isolation).not.toMatch(/CatalogRecordDesk/);
    expect(dex).toMatch(/Save experience test/);
    expect(dex).toMatch(/Run test/);
    expect(dex).toMatch(/No experience events/);
    expect(dex).toMatch(/No probe results/);
    expect(dex).toMatch(/activeLeaf === 'tests'/);
    expect(dex).toMatch(/activeLeaf === 'results'/);
    expect(casb).toMatch(/Save CASB profile/);
    expect(casb).toMatch(/Scan stored text/);
    expect(casb).toMatch(/No scan findings/);
    expect(casb).toMatch(/activeLeaf === 'scans'/);
    expect(casb).toMatch(/activeLeaf === 'findings'/);
    expect(dlp).toMatch(/Save DLP profile/);
    expect(dlp).toMatch(/No scan matches/);
    expect(dlp).toMatch(/activeLeaf === 'profiles'/);
    expect(dlp).toMatch(/activeLeaf === 'matches'/);
    expect(isolation).toMatch(/Save isolation policy/);
    expect(isolation).toMatch(/Launch isolated session/);
    expect(isolation).toMatch(/Isolate fleets are not attached/);
    expect(isolation).toMatch(/activeLeaf === 'sessions'/);
    expect(isolation).toMatch(/Isolated sessions unavailable/);
  });

  it('identity empty copy stays on OpenID Connect without product-name catalogs', () => {
    const identity = read('components/zerotrust/panels.tsx');
    const editor = read('components/zerotrust/editors.tsx');
    const providers = read('lib/zerotrust/config.ts');
    expect(identity).toMatch(/Connect an OpenID Connect identity provider/);
    expect(identity).not.toMatch(/Google Workspace|Microsoft Entra ID|Okta|Auth0|Keycloak|GitHub/);
    expect(editor).toMatch(/Company sign-in/);
    expect(editor).not.toMatch(/Google Workspace/);
    expect(providers).not.toMatch(/Google Workspace|Microsoft Entra ID/);
    expect(providers).toMatch(/Generic OpenID Connect/);
  });
});
